import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { request } from "node:http";
import { dirname, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseEnv, promisify } from "node:util";

const exec = promisify(execFile);
const project = "bastet-grocer";
const root = fileURLToPath(new URL("../", import.meta.url));
const runId = `bgrt_${randomUUID().replaceAll("-", "")}`;
const name = `Milk ${runId}`;
const listA = randomUUID();
const listB = randomUUID();
const itemA = randomUUID();
const itemB = randomUUID();
let dockerPrefix, dbId, apiKey, cliEntry;
let secret, issuer, orgA, orgB, admin, member, outsider;
let fixturesAttempted = false;
let passed = 0;
let failed = 0;
const sessions = [];
const observers = [];

class TestError extends Error {}
class ScenarioAbort extends TestError {}
const safeMessage = (error) =>
	error instanceof TestError
		? error.message
		: "Unexpected error (details withheld).";
const safeCode = (code) =>
	typeof code === "string" && /^[A-Za-z0-9_]{1,64}$/.test(code)
		? code
		: "no safe code";

function check(condition, message) {
	if (!condition) throw new TestError(message);
}

function commandFailure(error) {
	// Emit only allowlisted diagnostic information. Child output, command
	// arguments, error.message and stack may contain credentials.
	const details = [];
	if (Number.isInteger(error.code)) details.push(`exit=${error.code}`);
	else if (
		[
			"ENOENT",
			"EACCES",
			"EPERM",
			"ERR_CHILD_PROCESS_STDIO_MAXBUFFER",
			"ETIMEDOUT",
			"UNKNOWN",
		].includes(error.code)
	) {
		details.push(`code=${error.code}`);
	}
	if (["SIGTERM", "SIGKILL", "SIGINT"].includes(error.signal))
		details.push(`signal=${error.signal}`);
	if (error.killed) details.push("child terminated (possible timeout)");
	const stderr = typeof error.stderr === "string" ? error.stderr : "";
	const hints = [
		[/unknown flag|unrecognized option/i, "unsupported CLI flag"],
		[
			/invalid.*(?:expiry|expiration|duration|timestamp)|(?:expiry|expiration|duration|timestamp).*invalid|cannot parse.*(?:time|duration)/i,
			"invalid expiry or duration",
		],
		[
			/invalid.*(?:json|payload)|(?:json|payload).*invalid|unexpected end of json/i,
			"invalid JSON claims",
		],
		[
			/docker daemon|docker engine|docker.*not running|cannot connect.*docker/i,
			"Docker connectivity",
		],
		[/signing key|jwt secret|private key/i, "signing-key related error"],
		[/timed out|deadline exceeded|timeout/i, "timeout reported by CLI"],
		[
			/connection refused|connection reset|network is unreachable/i,
			"connection failure",
		],
	];
	for (const [pattern, hint] of hints) {
		if (pattern.test(stderr)) details.push(hint);
	}
	if (stderr.trim()) details.push("stderr withheld");
	return details.length ? details.join("; ") : "no safe diagnostic available";
}

async function command(file, args, stage = "Docker command") {
	try {
		const { stdout } = await exec(file, args, {
			cwd: root,
			timeout: file === "docker" ? 30_000 : 60_000,
			maxBuffer: 2 * 1024 * 1024,
		});
		return stdout.trim();
	} catch (error) {
		throw new TestError(`Local ${stage} failed (${commandFailure(error)}).`);
	}
}

async function docker(args) {
	return command("docker", [...(dockerPrefix ?? []), ...args]);
}

async function inspect(container) {
	const [info] = JSON.parse(
		await docker(["inspect", "--type", "container", container]),
	);
	check(
		info.State.Running && /^[a-f0-9]{64}$/.test(info.Id),
		"Expected running local container.",
	);
	return info;
}

async function initializeLocal() {
	check(
		process.argv.slice(2).join(" ") === "--local-disposable" &&
			process.argv.length === 3,
		"Explicitly confirm disposable local database with --local-disposable.",
	);
	check(
		!process.env.DOCKER_HOST,
		"Unset DOCKER_HOST before running local tests.",
	);
	const context = await docker(["context", "show"]);
	const endpoint = await docker([
		"context",
		"inspect",
		context,
		"--format",
		"{{.Endpoints.docker.Host}}",
	]);
	check(
		endpoint.startsWith("unix:///") || endpoint.startsWith("npipe:////./pipe/"),
		"Refusing non-local Docker context.",
	);
	dockerPrefix = ["--context", context];
	const db = await inspect(`supabase_db_${project}`);
	check(
		/(?:^|\/)supabase\/postgres(?::|@|$)/.test(db.Config.Image),
		"Expected Supabase PostgreSQL image.",
	);
	const gateway = await inspect(`supabase_kong_${project}`);
	check(
		/(?:^|\/)kong(?::|@|$)/.test(gateway.Config.Image),
		"Expected local Kong gateway image.",
	);
	check(
		Object.keys(db.NetworkSettings.Networks).some((network) =>
			Object.hasOwn(gateway.NetworkSettings.Networks, network),
		),
		"Gateway and database must share a Docker network.",
	);
	const bindings = gateway.NetworkSettings.Ports["8000/tcp"] ?? [];
	check(
		bindings.some(
			({ HostIp, HostPort }) =>
				HostPort === "54321" && ["0.0.0.0", "127.0.0.1", ""].includes(HostIp),
		),
		"Expected local gateway on IPv4 port 54321.",
	);
	// Resolve the installed package's declared JS executable rather than invoking
	// a shell or downloading a CLI. JSON arguments remain intact on Windows.
	const packageFile = resolve(root, "node_modules/supabase/package.json");
	let cliPackage;
	try {
		cliPackage = JSON.parse(await readFile(packageFile, "utf8"));
	} catch {
		throw new TestError(
			"Install repository dependencies with npm ci before running Realtime tests.",
		);
	}
	check(
		typeof cliPackage.bin?.supabase === "string" &&
			/\.m?js$/.test(cliPackage.bin.supabase),
		"Expected installed Supabase JavaScript CLI entry point.",
	);
	cliEntry = resolve(dirname(packageFile), cliPackage.bin.supabase);
	const raw = await cli(["status", "-o", "json"], "status");
	let status;
	try {
		status = JSON.parse(raw);
	} catch {
		throw new TestError("Local Supabase status did not return JSON.");
	}
	const env = status.env ?? status;
	check(
		["http://127.0.0.1:54321", "http://localhost:54321"].includes(env.API_URL),
		"Refusing unexpected API URL.",
	);
	apiKey = env.PUBLISHABLE_KEY;
	check(
		typeof apiKey === "string" &&
			/^sb_publishable_[A-Za-z0-9_-]+$/.test(apiKey),
		"Local CLI did not provide a modern publishable key. Do not substitute legacy or hosted keys.",
	);
	dbId = db.Id;
}

function cli(args, stage) {
	return command(
		process.execPath,
		[cliEntry, ...args],
		`Supabase CLI: ${stage}`,
	);
}

async function loadConfiguration() {
	// Read only the dedicated test file; never use the application's .env or inherited keys.
	const file = resolve(root, ".env.integration.local");
	let config;
	try {
		config = parseEnv(await readFile(file, "utf8"));
	} catch {
		throw new TestError(
			"Create .env.integration.local in the repository root first.",
		);
	}
	const ignored = await command(
		"git",
		["check-ignore", ".env.integration.local"],
		"Git ignore check",
	);
	check(
		ignored === ".env.integration.local",
		"The integration environment file must be Git-ignored and untracked.",
	);
	secret = config.CLERK_SECRET_KEY;
	check(
		typeof secret === "string" && /^sk_test_[A-Za-z0-9_-]+$/.test(secret),
		"Only a Clerk development secret key is accepted.",
	);
	admin = config.TEST_CLERK_ADMIN_USER_ID;
	member = config.TEST_CLERK_MEMBER_USER_ID;
	outsider = config.TEST_CLERK_OUTSIDER_USER_ID;
	orgA = config.TEST_CLERK_ORG_A_ID;
	orgB = config.TEST_CLERK_ORG_B_ID;
	check(
		[admin, member, outsider].every(
			(id) => typeof id === "string" && /^user_[A-Za-z0-9]+$/.test(id),
		) && new Set([admin, member, outsider]).size === 3,
		"Provide three distinct Clerk test user IDs.",
	);
	check(
		[orgA, orgB].every(
			(id) => typeof id === "string" && /^org_[A-Za-z0-9]+$/.test(id),
		) && orgA !== orgB,
		"Provide two distinct Clerk test organization IDs.",
	);
	const localConfig = await readFile(
		resolve(root, "supabase/config.jsonc"),
		"utf8",
	);
	const block = localConfig.match(/"clerk"\s*:\s*\{([^{}]*)\}/)?.[1];
	const domains = block
		?.split(/\r?\n/)
		.filter((line) => !line.trim().startsWith("//"))
		.join("\n");
	const domain = domains?.match(/"domain"\s*:\s*"([a-z0-9.-]+)"/)?.[1];
	check(
		domains &&
			/"enabled"\s*:\s*true/.test(domains) &&
			domain?.endsWith(".clerk.accounts.dev"),
		"Expected enabled Clerk development provider in local supabase/config.jsonc.",
	);
	issuer = `https://${domain}`;
}

async function clerk(method, path, body, stage) {
	// Fixed official backend endpoint; never follow redirects with credentials.
	let response;
	try {
		response = await fetch(`https://api.clerk.com/v1/${path}`, {
			method,
			headers: {
				Authorization: `Bearer ${secret}`,
				Accept: "application/json",
				...(body === undefined ? {} : { "Content-Type": "application/json" }),
			},
			body: body === undefined ? undefined : JSON.stringify(body),
			redirect: "error",
			signal: AbortSignal.timeout(20000),
		});
	} catch {
		throw new TestError(`Clerk ${stage}: network request failed or timed out.`);
	}
	let data;
	try {
		data = await response.json();
	} catch {
		throw new TestError(
			`Clerk ${stage}: non-JSON response (HTTP ${response.status}).`,
		);
	}
	check(
		response.ok,
		`Clerk ${stage}: HTTP ${response.status} (${safeCode(data?.errors?.[0]?.code)}).`,
	);
	return data;
}

async function validateIdentity(identity) {
	const user = await clerk(
		"GET",
		`users/${identity.user}`,
		undefined,
		`read ${identity.label} user`,
	);
	check(
		user.id === identity.user &&
			user.email_addresses?.some((email) =>
				/\+clerk_test@/i.test(email.email_address ?? ""),
			),
		`Expected a dedicated +clerk_test email for ${identity.label}.`,
	);
	const result = await clerk(
		"GET",
		`users/${identity.user}/organization_memberships?limit=100`,
		undefined,
		`read ${identity.label} memberships`,
	);
	check(
		Array.isArray(result.data) &&
			result.total_count === 1 &&
			result.data.length === 1 &&
			result.data[0].organization?.id === identity.org &&
			result.data[0].role === identity.role,
		`Unexpected organization membership for ${identity.label}.`,
	);
}

async function createSession(identity) {
	const session = await clerk(
		"POST",
		"sessions",
		{ user_id: identity.user, active_organization_id: identity.org },
		`create ${identity.label} session`,
	);
	check(
		typeof session.id === "string" && /^sess_[A-Za-z0-9]+$/.test(session.id),
		`Clerk did not return a valid session ID for ${identity.label}.`,
	);
	sessions.push(session.id);
	check(
		session.user_id === identity.user && session.status === "active",
		`Unexpected session identity or status for ${identity.label}.`,
	);
	return { ...identity, sessionId: session.id, cached: null };
}

function decodeJWT(jwt) {
	try {
		const parts = jwt.split(".");
		if (
			parts.length !== 3 ||
			parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))
		)
			throw new Error();
		return parts
			.slice(0, 2)
			.map((part) =>
				JSON.parse(Buffer.from(part, "base64url").toString("utf8")),
			);
	} catch {
		throw new TestError("Clerk returned an unreadable session JWT.");
	}
}

async function getToken(identity, force = false) {
	const now = Math.floor(Date.now() / 1000);
	if (!force && identity.cached && identity.cached.claims.exp > now + 30)
		return identity.cached;
	const response = await clerk(
		"POST",
		`sessions/${identity.sessionId}/tokens`,
		{},
		`mint ${identity.label} session token`,
	);
	const jwt = response.jwt;
	const [header, claims] = decodeJWT(jwt);
	check(
		["RS256", "ES256"].includes(header.alg) &&
			claims.iss === issuer &&
			claims.sub === identity.user &&
			claims.sid === identity.sessionId &&
			claims.role === "authenticated",
		`Unexpected issuer, identity or database role for ${identity.label}. Check native Clerk/Supabase integration.`,
	);
	const role = claims.org_role ?? claims.o?.rol;
	check(
		(claims.org_id ?? claims.o?.id) === identity.org &&
			(role === identity.role || `org:${role}` === identity.role),
		`Unexpected active organization claims for ${identity.label}.`,
	);
	check(
		Number.isFinite(claims.exp) &&
			claims.exp > now + 30 &&
			Number.isFinite(claims.iat),
		`Session token for ${identity.label} has insufficient lifetime.`,
	);
	identity.cached = { jwt, claims };
	return identity.cached;
}

function sql(statement) {
	return docker([
		"exec",
		"-e",
		"PGOPTIONS=-c statement_timeout=15000",
		dbId,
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
		"-c",
		statement,
	]);
}
const literal = (value) => `'${String(value).replaceAll("'", "''")}'`;
const ids = (...values) => values.map(literal).join(",");
// Native HTTP, fixed loopback only: no environment proxy, redirects or arbitrary URLs.
function api(
	jwt,
	path,
	{ method = "GET", body, prefer = "return=representation" } = {},
) {
	return new Promise((resolve, reject) => {
		const payload = body === undefined ? undefined : JSON.stringify(body);
		const req = request(
			{
				hostname: "127.0.0.1",
				port: 54321,
				agent: false,
				path: `/rest/v1/${path}`,
				method,
				headers: {
					apikey: apiKey,
					...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
					Accept: "application/json",
					Prefer: prefer,
					...(payload === undefined
						? {}
						: {
								"Content-Type": "application/json",
								"Content-Length": Buffer.byteLength(payload),
							}),
				},
			},
			(res) => {
				let raw = "";
				res.setEncoding("utf8");
				res.on("data", (chunk) => {
					raw += chunk;
					if (raw.length > 1_000_000)
						req.destroy(new TestError("Response too large."));
				});
				res.on("error", () =>
					reject(new TestError("Local HTTP response interrupted.")),
				);
				res.on("end", () => {
					let data;
					try {
						data = raw ? JSON.parse(raw) : null;
					} catch {
						reject(
							new TestError(`Non-JSON HTTP response (${res.statusCode}).`),
						);
						return;
					}
					resolve({ status: res.statusCode, data });
				});
			},
		);
		const timer = setTimeout(
			() => req.destroy(new TestError("HTTP deadline exceeded.")),
			15_000,
		);
		req.on("close", () => clearTimeout(timer));
		req.on("error", () =>
			reject(new TestError("Local HTTP request failed or timed out.")),
		);
		req.end(payload);
	});
}

function ok(result, status = 200) {
	const statuses = Array.isArray(status) ? status : [status];
	check(
		statuses.includes(result.status),
		`Expected HTTP ${statuses.join("/")}; got ${result.status} (${safeCode(result.data?.code)}).`,
	);
	return result.data;
}
async function scenario(label, fn) {
	try {
		await fn();
		passed++;
		console.log(`PASS ${label}`);
	} catch (error) {
		failed++;
		console.error(`FAIL ${label}: ${safeMessage(error)}`);
	}
}

// No row identifiers are required. Issue one household mutation at a time,
// then compare every connected observer against cumulative expected counts.
const tableRows = { lists: [listA, listB], items: [itemA, itemB] };
const collections = Object.keys(tableRows);

function capture(observer, table, message) {
	const body = message?.payload;
	// realtime.send can append its own random message UUID.
	const id = body?.id;
	const minimal =
		body &&
		typeof body === "object" &&
		!Array.isArray(body) &&
		Object.keys(body).every((key) => key === "id") &&
		(id === undefined ||
			(typeof id === "string" &&
				/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
					id,
				) &&
				![listA, listB, itemA, itemB].includes(id) &&
				(!message.meta?.id || message.meta.id === id)));
	if (message?.event !== "changed" || !minimal) observer.invalid = true;
	observer.received[table]++;
}

async function join(observer, table, foreign) {
	const { account, client } = observer;
	const organization = foreign
		? account.org === orgA
			? orgB
			: orgA
		: account.org;
	const channel = client.channel(`bastet:${table}:${organization}`, {
		config: { private: true },
	});
	channel.on("broadcast", { event: "*" }, (message) => {
		if (foreign) observer.invalid = true;
		else capture(observer, table, message);
	});
	const context = `${account.label} ${table} ${foreign ? "foreign" : "own"}`;
	await new Promise((resolve, reject) => {
		let settled = false;
		const timer = setTimeout(() => finish("Join deadline exceeded"), 45000);
		function finish(reason) {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			if (reason) reject(new TestError(`${context}: ${reason}.`));
			else resolve();
		}
		channel.subscribe((status, error) => {
			if (status === "SUBSCRIBED") {
				if (foreign) observer.invalid = true;
				finish(foreign ? "foreign private join succeeded" : null);
				return;
			}
			if (!["CLOSED", "CHANNEL_ERROR", "TIMED_OUT"].includes(status)) return;
			if (!foreign) observer.broken = true;
			const denied =
				status === "CHANNEL_ERROR" &&
				/do not have permissions? to read from this channel topic|\bunauthorized\b/i.test(
					error?.message ?? "",
				);
			finish(foreign && denied ? null : "no conclusive authorization result");
		});
	});
	if (foreign) await client.removeChannel(channel);
}

async function subscribe(createClient, account) {
	const initial = await getToken(account);
	const client = createClient("http://127.0.0.1:54321", apiKey, {
		accessToken: async () => (await getToken(account)).jwt,
		realtime: { heartbeatIntervalMs: 15000 },
	});
	const observer = {
		account,
		client,
		initialExp: initial.claims.exp,
		own: {
			lists: account.org === orgA ? listA : listB,
			items: account.org === orgA ? itemA : itemB,
		},
		received: { lists: 0, items: 0 },
		expected: { lists: 0, items: 0 },
		invalid: false,
		broken: false,
	};
	observers.push(observer);
	await client.realtime.setAuth();
	for (const table of collections) await join(observer, table, false);
	console.log(`Ready: ${account.label} (two private household topics).`);
}

function healthy() {
	check(observers.length === 3, "Missing observers.");
	for (const o of observers) {
		check(
			!o.broken,
			`${o.account.label}: subscription interrupted. Results inconclusive.`,
		);
		check(
			!o.invalid,
			`${o.account.label}: unexpected payload or unauthorized topic access.`,
		);
		for (const table of collections)
			check(
				o.received[table] <= o.expected[table],
				`${o.account.label}: unexpected or duplicate ${table} event.`,
			);
	}
}

async function writeAndCheck(table, index, statement) {
	const org = index === 0 ? orgA : orgB;
	healthy();
	for (const o of observers) if (o.account.org === org) o.expected[table]++;
	await sql(statement);
	const deadline = Date.now() + 30000;
	while (true) {
		healthy();
		if (observers.every((o) => o.received[table] === o.expected[table])) break;
		check(
			Date.now() < deadline,
			`Missing authorized ${table} invalidation for household ${index + 1}.`,
		);
		await delay(100);
	}
	// Bounded negative control. Counts remain live through the final check.
	await delay(1500);
	healthy();
}
async function verifyFixtureReads(table, valueA, valueB) {
	const column = table === "lists" ? "title" : "quantity";
	for (const observer of observers) {
		const { jwt } = await getToken(observer.account);
		const expected = observer.account.org === orgA ? valueA : valueB;
		const data = ok(
			await api(
				jwt,
				`${table}?select=id,${column}&id=in.(${tableRows[table].join(",")})`,
			),
		);
		check(
			Array.isArray(data) &&
				data.length === 1 &&
				data[0].id === observer.own[table] &&
				data[0][column] === expected,
			`Fixture HTTP visibility or stored value mismatch for ${observer.account.label} (${table}).`,
		);
	}
	console.log(
		`HTTP fixture visibility verified for all three identities (${table}).`,
	);
}

async function cleanup() {
	// Never delete all records belonging to persistent test accounts.
	await sql(
		`begin; delete from public.items where id in (${ids(itemA, itemB)}); delete from public.lists where id in (${ids(listA, listB)}); commit;`,
	);
	const remaining = await sql(
		`select (select count(*) from public.items where id in (${ids(itemA, itemB)})) + (select count(*) from public.lists where id in (${ids(listA, listB)}));`,
	);
	check(remaining === "0", "Run-specific fixture cleanup incomplete.");
	console.log("Committed Realtime test fixtures removed.");
}
async function closeObservers() {
	for (const observer of observers) {
		try {
			const result = await observer.client.removeAllChannels();
			check(
				result.every((status) => status === "ok"),
				"Channel cleanup was not acknowledged.",
			);
		} catch {
			failed++;
			console.error(`Channel cleanup failed for ${observer.account.label}.`);
		} finally {
			try {
				await observer.client.realtime.disconnect();
			} catch {
				failed++;
				console.error(`Socket cleanup failed for ${observer.account.label}.`);
			}
		}
	}
}

async function run() {
	const identities = [
		{ label: "administrator", user: admin, org: orgA, role: "org:admin" },
		{ label: "member", user: member, org: orgA, role: "org:member" },
		{ label: "outsider", user: outsider, org: orgB, role: "org:admin" },
	];
	for (const identity of identities) await validateIdentity(identity);
	console.log(
		"Dedicated test identities and exclusive organization memberships verified.",
	);
	const accounts = [];
	for (const identity of identities)
		accounts.push(await createSession(identity));
	for (const account of accounts) {
		const { jwt } = await getToken(account);
		const data = ok(
			await api(jwt, "item_categories?select=value&value=eq.dairy"),
		);
		check(
			data.length === 1 && data[0].value === "dairy",
			`Local API did not accept ${account.label} Clerk token.`,
		);
	}
	const publication = await sql(
		"select count(*) from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename in ('lists','items');",
	);
	check(
		publication === "0",
		"Legacy publication still exposes grocery changes.",
	);
	const { createClient } = await import("@supabase/supabase-js");
	for (const account of accounts) await subscribe(createClient, account);
	healthy();
	await scenario(
		"All six foreign private joins are explicitly denied",
		async () => {
			for (const observer of observers)
				for (const table of collections) await join(observer, table, true);
			healthy();
		},
	);
	if (failed) throw new ScenarioAbort("Stopping before fixture creation.");
	fixturesAttempted = true;
	const households = [
		{ org: orgA, user: admin, list: listA, item: itemA },
		{ org: orgB, user: outsider, list: listB, item: itemB },
	];
	async function pair(label, table, statement, values) {
		await scenario(label, async () => {
			for (const [index, h] of households.entries())
				await writeAndCheck(table, index, statement(h, index));
			if (values) await verifyFixtureReads(table, ...values);
			healthy();
		});
		if (failed)
			throw new ScenarioAbort("Stopping dependent delivery scenarios.");
	}
	await pair(
		"List INSERT delivery and isolation",
		"lists",
		(h) =>
			`insert into public.lists(id,org_id,title,created_by) values (${ids(h.list, h.org, runId, h.user)});`,
		[runId, runId],
	);
	await pair(
		"Item INSERT delivery and isolation",
		"items",
		(h, i) =>
			`insert into public.items(id,list_id,org_id,name,quantity,category) values (${ids(h.item, h.list, h.org, name)},${2 + i},'dairy');`,
		[2, 3],
	);
	const titles = [`A ${runId}`, `B ${runId}`];
	await pair(
		"List UPDATE delivery and isolation",
		"lists",
		(h, i) =>
			`update public.lists set title=${literal(titles[i])} where id=${literal(h.list)};`,
		titles,
	);
	await pair(
		"Item UPDATE delivery and isolation",
		"items",
		(h, i) =>
			`update public.items set quantity=${4 + i} where id=${literal(h.item)};`,
		[4, 5],
	);

	const expiry = Math.max(...observers.map((o) => o.initialExp));
	const wait = Math.max(0, expiry * 1000 - Date.now() + 5000);
	check(wait <= 180000, "Unexpected initial Clerk token lifetime.");
	console.log(
		`Observing connected token refresh for ${Math.ceil(wait / 1000)}s.`,
	);
	await delay(wait);
	healthy();
	check(
		observers.every((o) => o.account.cached.claims.exp > expiry),
		"Expected refreshed Clerk tokens.",
	);
	await pair(
		"Delivery after original Clerk token expiry",
		"items",
		(h, i) =>
			`update public.items set quantity=${6 + i} where id=${literal(h.item)};`,
		[6, 7],
	);
	for (const table of ["items", "lists"]) {
		await pair(
			`${table} DELETE delivery and isolation`,
			table,
			(_h, i) =>
				`delete from public.${table} where id=${literal(tableRows[table][i])};`,
		);
	}
	await delay(2000);
	healthy();
}

try {
	await initializeLocal();
	await loadConfiguration();
	console.log(`Local Realtime integration test run: ${runId}`);
	await run();
} catch (error) {
	if (!(error instanceof ScenarioAbort)) failed++;
	console.error(`Realtime integration runner failed: ${safeMessage(error)}`);
} finally {
	await closeObservers();
	if (dbId && fixturesAttempted) {
		try {
			await cleanup();
		} catch (error) {
			failed++;
			console.error(`Cleanup failed for ${runId}: ${safeMessage(error)}`);
		}
	}
	let revoked = 0;
	for (const sessionId of sessions) {
		try {
			await clerk(
				"POST",
				`sessions/${sessionId}/revoke`,
				{},
				"revoke test session",
			);
			revoked++;
		} catch (error) {
			failed++;
			console.error(`Session cleanup failed: ${safeMessage(error)}`);
		}
	}
	if (sessions.length)
		console.log(`Clerk test sessions revoked: ${revoked}/${sessions.length}`);
	console.log(
		`Realtime delivery scenarios: ${passed} passed, ${failed} failed`,
	);
	if (failed) process.exitCode = 1;
}
