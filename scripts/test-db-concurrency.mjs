import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

// Local disposable Supabase stack only. No connection URLs or hosted credentials.
const exec = promisify(execFile);
const runId = `bgct_${randomUUID().replaceAll("-", "")}`;
const org = `org_${runId}`;
const emptyOrg = `${org}_empty`;
const deleteOrg = `${org}_delete`;
const rollbackOrg = `${org}_rollback`;
const admin = `user_${runId}_admin`;
const member = `user_${runId}_member`;
const containerName = "supabase_db_bastet-grocer";
let dockerPrefix;
let containerId;
let caseNumber = 0;

function literal(value) {
	return `'${String(value).replaceAll("'", "''")}'`;
}

async function docker(args) {
	const { stdout } = await exec("docker", args, {
		timeout: 10_000,
		maxBuffer: 1024 * 1024,
	});
	return stdout.trim();
}

async function selectLocalContainer() {
	assert.deepEqual(
		process.argv.slice(2),
		["--local-disposable"],
		"Explicitly confirm a disposable local database with --local-disposable.",
	);
	assert.ok(
		!process.env.DOCKER_HOST,
		"Unset DOCKER_HOST before running local tests.",
	);
	const context = await docker(["context", "show"]);
	const host = await docker([
		"context",
		"inspect",
		context,
		"--format",
		"{{.Endpoints.docker.Host}}",
	]);
	assert.ok(
		host.startsWith("unix:///") || host.startsWith("npipe:////./pipe/"),
		`Refusing non-local Docker endpoint: ${host}`,
	);
	dockerPrefix = ["--context", context];
	const info = await docker([
		...dockerPrefix,
		"inspect",
		"--type",
		"container",
		"--format",
		"{{.Id}} {{.State.Running}} {{.Config.Image}}",
		containerName,
	]);
	const [id, running, image] = info.split(/\s+/);
	assert.match(id, /^[a-f0-9]{64}$/);
	assert.equal(running, "true", "Start the local Supabase stack first.");
	assert.match(
		image,
		/(?:^|\/)supabase\/postgres(?::|@|$)/,
		"Expected a Supabase PostgreSQL container.",
	);
	containerId = id;
}

function psqlArgs(name) {
	return [
		...dockerPrefix,
		"exec",
		"-i",
		"-e",
		`PGAPPNAME=${name}`,
		"-e",
		"PGOPTIONS=-c statement_timeout=30000 -c idle_in_transaction_session_timeout=45000",
		containerId,
		"psql",
		"-X",
		"-w",
		"-qAt",
		"-h",
		"/var/run/postgresql",
		"-U",
		"postgres",
		"-d",
		"postgres",
		"-v",
		"ON_ERROR_STOP=1",
		"-v",
		"VERBOSITY=verbose",
	];
}

// The promise always resolves, even for a deliberately rejected RPC.
function session(name) {
	const child = spawn("docker", psqlArgs(name), {
		stdio: ["pipe", "pipe", "pipe"],
	});
	let stdout = "";
	let stderr = "";
	let result;
	child.stdout.setEncoding("utf8");
	child.stderr.setEncoding("utf8");
	child.stdout.on("data", (chunk) => {
		stdout += chunk;
	});
	child.stderr.on("data", (chunk) => {
		stderr += chunk;
	});
	// A failed psql process can close stdin before the controller writes again.
	child.stdin.on("error", (error) => {
		stderr += `\n${error.message}`;
	});
	const watchdog = setTimeout(() => child.kill(), 55_000);
	const done = new Promise((resolve) => {
		function finish(code, signal) {
			if (result) return;
			clearTimeout(watchdog);
			result = { code, signal, stdout: stdout.trim(), stderr: stderr.trim() };
			resolve(result);
		}
		child.once("error", (error) => {
			stderr += error.message;
			finish(null, null);
		});
		child.once("close", finish);
	});
	return {
		child,
		done,
		get stdout() {
			return stdout;
		},
		get result() {
			return result;
		},
	};
}

function successful(result) {
	assert.equal(
		result.code,
		0,
		result.stderr || `psql exited (${result.signal})`,
	);
	return result.stdout;
}

async function sql(statement) {
	const connection = session(`${runId}_observer`);
	connection.child.stdin.end(`${statement}\n`);
	return successful(await connection.done);
}

function transaction(user, household, role) {
	const claims = JSON.stringify({
		role: "authenticated",
		sub: user,
		org_id: household,
		org_role: role,
	});
	return `begin isolation level read committed;\nset local request.jwt.claims = ${literal(claims)};\nset local role authenticated;\n`;
}

async function waitUntil(check, message, ms = 12_000) {
	const deadline = Date.now() + ms;
	while (Date.now() < deadline) {
		if (await check()) return;
		await delay(100);
	}
	throw new Error(message);
}

// A performs a real RPC and holds its transaction. B performs a real RPC in a
// different backend. Only release A after PostgreSQL confirms A blocks B.
async function race({
	first,
	second,
	household = org,
	secondUser = member,
	firstRole = "org:admin",
	secondRole = secondUser === admin ? "org:admin" : "org:member",
	rejection,
	rollback = false,
}) {
	caseNumber += 1;
	const aName = `${runId}_${caseNumber}_a`;
	const bName = `${runId}_${caseNumber}_b`;
	const a = session(aName);
	let b;
	try {
		a.child.stdin.write(
			`${transaction(admin, household, firstRole)}${first};\n\\echo FIRST_RPC_DONE\n`,
		);
		await waitUntil(() => {
			assert.ok(
				!a.result,
				a.result?.stderr || "First session exited before the RPC completed.",
			);
			return a.stdout.split(/\r?\n/).includes("FIRST_RPC_DONE");
		}, "First RPC never completed.");
		const firstValue = a.stdout
			.split(/\r?\n/)
			.filter((line) => line && line !== "FIRST_RPC_DONE")
			.join("\n");
		b = session(bName);
		b.child.stdin.end(
			`${transaction(secondUser, household, secondRole)}${second};\ncommit;\n`,
		);
		await waitUntil(async () => {
			assert.ok(
				!b.result,
				b.result?.stderr || "Second RPC completed without observed contention.",
			);
			return (
				(await sql(`select exists (
				select 1 from pg_stat_activity a cross join pg_stat_activity b
				where a.application_name=${literal(aName)} and b.application_name=${literal(bName)}
				and a.pid=any(pg_blocking_pids(b.pid))
			);`)) === "t"
			);
		}, "PostgreSQL did not report session B blocked by session A.");
		a.child.stdin.end(rollback ? "rollback;\n" : "commit;\n");
		successful(await a.done);
		const bResult = await b.done;
		if (rejection) {
			assert.equal(bResult.code, 3, bResult.stderr);
			assert.match(bResult.stderr, /ERROR:\s+P0001:/);
			assert.ok(bResult.stderr.includes(rejection), bResult.stderr);
			return [firstValue, null];
		}
		return [firstValue, successful(bResult)];
	} finally {
		if (!a.child.stdin.destroyed && !a.child.stdin.writableEnded)
			a.child.stdin.end("rollback;\n");
		await a.done;
		if (b) await b.done;
	}
}

async function listFixture(household, title) {
	const id = randomUUID();
	await sql(
		`insert into public.lists(id,org_id,title,created_by) values (${literal(id)},${literal(household)},${literal(title)},${literal(admin)});`,
	);
	return id;
}

async function itemFixture(
	listId,
	name,
	quantity,
	note = "original",
	completed = false,
) {
	const id = randomUUID();
	await sql(`insert into public.items(id,list_id,org_id,name,name_key,quantity,category,note,completed)
		values (${literal(id)},${literal(listId)},${literal(org)},${literal(name)},'ignored',${quantity},'other',${literal(note)},${completed});`);
	return id;
}

async function quickFixture(name, quantity, note = "original") {
	const id = randomUUID();
	await sql(`insert into public.quick_add_items(id,user_id,name,name_key,quantity,category,note)
		values (${literal(id)},${literal(admin)},${literal(name)},'ignored',${quantity},'other',${literal(note)});`);
	return id;
}

function quantityRpc(kind, id, delta) {
	return `select quantity from public.${kind === "item" ? "change_item_quantity" : "change_quick_add_quantity"}(${literal(id)},${delta})`;
}

async function quantityRace(
	listId,
	kind,
	name,
	initial,
	delta,
	firstQuantity,
	finalQuantity,
	rejection,
) {
	const isItem = kind === "item";
	const id = isItem
		? await itemFixture(listId, name, initial)
		: await quickFixture(name, initial);
	const query = quantityRpc(kind, id, delta);
	const [first, second] = await race({
		first: query,
		second: query,
		secondUser: isItem ? member : admin,
		rejection,
	});
	assert.equal(first, String(firstQuantity));
	assert.equal(second, rejection ? null : String(finalQuantity));
	assert.equal(
		await sql(
			`select quantity from public.${isItem ? "items" : "quick_add_items"} where id=${literal(id)};`,
		),
		String(finalQuantity),
	);
}

async function runCases() {
	let passed = 0;
	let failed = 0;
	async function test(name, callback) {
		try {
			await callback();
			passed += 1;
			console.log(`PASS ${name}`);
		} catch (error) {
			failed += 1;
			console.error(`FAIL ${name}: ${error.stack ?? error}`);
		}
	}

	const listId = await listFixture(org, "Concurrency fixtures");
	await test("Concurrent initialization creates one default list", async () => {
		const query = "select id from public.ensure_default_list()";
		const [a, b] = await race({
			first: query,
			second: query,
			household: emptyOrg,
		});
		assert.match(a, /^[0-9a-f-]{36}$/);
		assert.equal(a, b);
		assert.equal(
			await sql(
				`select count(*) from public.lists where org_id=${literal(emptyOrg)};`,
			),
			"1",
		);
	});
	await test("Concurrent deletion cannot remove the final list", async () => {
		const firstId = await listFixture(deleteOrg, "First");
		const secondId = await listFixture(deleteOrg, "Second");
		const [a] = await race({
			household: deleteOrg,
			secondRole: "org:admin",
			first: `select public.delete_grocery_list(${literal(firstId)})`,
			second: `select public.delete_grocery_list(${literal(secondId)})`,
			rejection: "Every household needs at least one shopping list.",
		});
		assert.equal(a, firstId);
		assert.equal(
			await sql(
				`select id from public.lists where org_id=${literal(deleteOrg)};`,
			),
			secondId,
		);
	});
	for (const kind of ["item", "quick"]) {
		await test(`${kind}: two increments are retained`, () =>
			quantityRace(listId, kind, `${kind} increments`, 5, 1, 6, 7));
		await test(`${kind}: concurrent increments cannot exceed 99`, () =>
			quantityRace(
				listId,
				kind,
				`${kind} maximum`,
				98,
				1,
				99,
				99,
				"Quantity cannot exceed 99.",
			));
		await test(`${kind}: concurrent decrements cannot fall below 1`, () =>
			quantityRace(
				listId,
				kind,
				`${kind} minimum`,
				2,
				-1,
				1,
				1,
				"Quantity cannot be below 1.",
			));
	}
	await test("Concurrent normalized shopping item additions merge", async () => {
		const [a, b] = await race({
			first: `select quantity from public.add_or_increment_item(${literal(listId)},'  Race Milk  ',2,'other')`,
			second: `select quantity from public.add_or_increment_item(${literal(listId)},'RACE MILK',3,'other')`,
		});
		assert.deepEqual([a, b], ["2", "5"]);
		assert.equal(
			await sql(
				`select count(*)||':'||min(quantity) from public.items where list_id=${literal(listId)} and name_key='race milk';`,
			),
			"1:5",
		);
	});
	await test("Concurrent normalized Quick Add additions merge", async () => {
		const [a, b] = await race({
			secondUser: admin,
			first:
				"select action||':'||quantity from public.add_or_increment_quick_add_item('Race Bread',2,'other')",
			second:
				"select action||':'||quantity from public.add_or_increment_quick_add_item(' RACE BREAD ',3,'other')",
		});
		assert.deepEqual([a, b], ["created:2", "updated:5"]);
		assert.equal(
			await sql(
				`select count(*)||':'||min(quantity) from public.quick_add_items where user_id=${literal(admin)} and name_key='race bread';`,
			),
			"1:5",
		);
	});
	await test("Concurrent Quick Add transfer overflow leaves winning write and personal item intact", async () => {
		const id = await itemFixture(listId, "Race Transfer", 98, "original", true);
		const quickId = await quickFixture("Race Transfer", 1, "loser");
		const [a] = await race({
			secondUser: admin,
			first: `select quantity from public.add_or_increment_item(${literal(listId)},'Race Transfer',1,'other','winner')`,
			second: `select quantity from public.add_quick_add_to_list(${literal(quickId)},${literal(listId)})`,
			rejection: "Shopping item combined quantity exceeds 99.",
		});
		assert.equal(a, "99");
		assert.deepEqual(
			JSON.parse(
				await sql(
					`select json_build_array(quantity, note, completed, category) from public.items where id=${literal(id)};`,
				),
			),
			[99, "winner", false, "other"],
		);
		assert.deepEqual(
			JSON.parse(
				await sql(
					`select json_build_array(quantity, note) from public.quick_add_items where id=${literal(quickId)};`,
				),
			),
			[1, "loser"],
		);
	});
	await test("Waiting initializer succeeds after first transaction rolls back", async () => {
		const query = "select id from public.ensure_default_list()";
		const [a, b] = await race({
			first: query,
			second: query,
			household: rollbackOrg,
			rollback: true,
		});
		assert.match(a, /^[0-9a-f-]{36}$/);
		assert.match(b, /^[0-9a-f-]{36}$/);
		assert.notEqual(a, b);
		assert.equal(
			await sql(
				`select id from public.lists where org_id=${literal(rollbackOrg)};`,
			),
			b,
		);
	});
	console.log(
		`Concurrency scenarios: ${passed} passed, ${failed} failed (${passed + failed} total)`,
	);
	if (failed) process.exitCode = 1;
}

async function cleanup() {
	const orgs = [org, emptyOrg, deleteOrg, rollbackOrg].map(literal).join(",");
	const users = [admin, member].map(literal).join(",");
	// All normal session processes have exited. Terminate any orphaned test
	// backends (only this run's exact prefix) before removing committed fixtures.
	await sql(`select pg_terminate_backend(pid) from pg_stat_activity
		where starts_with(application_name,${literal(`${runId}_`)}) and pid<>pg_backend_pid();`);
	await sql(`begin;
		delete from public.items where org_id in (${orgs});
		delete from public.lists where org_id in (${orgs});
		delete from public.quick_add_items where user_id in (${users});
		commit;`);
	assert.equal(
		await sql(`select (select count(*) from public.items where org_id in (${orgs})) +
		(select count(*) from public.lists where org_id in (${orgs})) +
		(select count(*) from public.quick_add_items where user_id in (${users}));`),
		"0",
	);
	console.log("Committed test fixtures removed.");
}

async function main() {
	await selectLocalContainer();
	assert.equal(
		await sql(
			"select current_database() || ':' || current_user || ':' || (inet_server_addr() is null)::text;",
		),
		"postgres:postgres:true",
	);
	assert.equal(
		await sql(
			"select count(*) from public.item_categories where value='other';",
		),
		"1",
		"Apply local migrations and category seed first.",
	);
	console.log(`Local concurrency test run: ${runId}`);
	console.log(`Container: ${containerName}`);
	try {
		await runCases();
	} finally {
		await cleanup();
	}
}

try {
	await main();
} catch (error) {
	console.error(error.stack ?? error);
	process.exitCode = 1;
}
