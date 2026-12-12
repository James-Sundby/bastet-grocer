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
const runId = `bgcl_${randomUUID().replaceAll("-", "")}`;
const name = `Milk ${runId}`;
const key = name.toLowerCase();
const extraTitle = `Extra ${runId}`;
const listA = randomUUID();
const listB = randomUUID();
const itemA = randomUUID();
const itemB = randomUUID();
const quickA = randomUUID();
const quickM = randomUUID();
let dockerPrefix, dbId, apiKey, cliEntry;
let secret, issuer, orgA, orgB, admin, member, outsider;
let fixturesAttempted = false;
let passed = 0;
let failed = 0;
const sessions = [];
class TestError extends Error {}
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
			"Install repository dependencies with npm ci before running HTTP tests.",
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
	if (!force && identity.cached && identity.cached.claims.exp > now + 20)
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
			claims.exp > now + 20 &&
			Number.isFinite(claims.iat),
		`Session token for ${identity.label} has insufficient lifetime.`,
	);
	identity.cached = { jwt, claims };
	return identity.cached;
}

function corruptSignature(jwt) {
	const [header, payload, signature] = jwt.split(".");
	const bytes = Buffer.from(signature, "base64url");
	bytes[0] ^= 1;
	return `${header}.${payload}.${bytes.toString("base64url")}`;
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
const extraListPredicate = () =>
	`org_id=${literal(orgA)} and created_by=${literal(admin)} and title=${literal(extraTitle)}`;
const prefPredicate = () =>
	`org_id in (${ids(orgA, orgB)}) and name_key=${literal(key)}`;

async function seed() {
	await sql(`begin;
    insert into public.lists(id,org_id,title,created_by) values
    (${literal(listA)},${literal(orgA)},${literal(runId)},${literal(admin)}),
    (${literal(listB)},${literal(orgB)},${literal(runId)},${literal(outsider)});
    insert into public.items(id,list_id,org_id,name,quantity,category) values
    (${literal(itemA)},${literal(listA)},${literal(orgA)},${literal(name)},2,'dairy'),
    (${literal(itemB)},${literal(listB)},${literal(orgB)},${literal(name)},3,'dairy');
    insert into public.quick_add_items(id,user_id,name,quantity,category) values
    (${literal(quickA)},${literal(admin)},${literal(name)},2,'dairy'),
    (${literal(quickM)},${literal(member)},${literal(name)},4,'dairy');
    insert into public.item_category_preferences(org_id,name_key,category) values
    (${literal(orgA)},${literal(key)},'dairy'),(${literal(orgB)},${literal(key)},'bakery');
    commit;`);
}

async function cleanup() {
	// Dedicated identities are reused. Never delete all rows for a user or organization.
	const listsPredicate = `id in (${ids(listA, listB)}) or (${extraListPredicate()})`;
	await sql(`begin;
    delete from public.item_category_preferences where ${prefPredicate()};
    delete from public.quick_add_items where id in (${ids(quickA, quickM)});
    delete from public.items where id in (${ids(itemA, itemB)});
    delete from public.lists where ${listsPredicate};
    commit;`);
	const remaining =
		await sql(`select (select count(*) from public.lists where ${listsPredicate})+
    (select count(*) from public.items where id in (${ids(itemA, itemB)}))+
    (select count(*) from public.quick_add_items where id in (${ids(quickA, quickM)}))+
    (select count(*) from public.item_category_preferences where ${prefPredicate()});`);
	check(remaining === "0", "Run-specific fixture cleanup incomplete.");
	console.log("Committed Clerk test fixtures removed.");
}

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
function denied(result, code = "42501", statuses = [403]) {
	check(
		statuses.includes(result.status) && result.data?.code === code,
		`Expected HTTP ${statuses.join("/")} / ${code}; got ${result.status} / ${safeCode(result.data?.code)}.`,
	);
}
function rows(result, ids) {
	const data = ok(result);
	check(
		Array.isArray(data) &&
			JSON.stringify(data.map((r) => r.id).sort()) ===
				JSON.stringify([...ids].sort()),
		"Unexpected visible or affected row IDs.",
	);
}
const rpc = (jwt, name, body = {}) =>
	api(jwt, `rpc/${name}`, { method: "POST", body });
const patch = (jwt, table, id, body) =>
	api(jwt, `${table}?id=eq.${id}`, { method: "PATCH", body });
const remove = (jwt, table, id) =>
	api(jwt, `${table}?id=eq.${id}`, { method: "DELETE" });
const insert = (jwt, table, body) => api(jwt, table, { method: "POST", body });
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
	const [a, m, b] = accounts;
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
	console.log("Genuine Clerk session claims and local API preflight passed.");
	fixturesAttempted = true;
	await seed();
	const jwt = async (account) => (await getToken(account)).jwt;
	// Filter by run-specific row IDs, not org_id or user_id. Existing test account data can remain untouched.
	const listPath = `lists?select=id&id=in.(${listA},${listB})`;
	const itemPath = `items?select=id&id=in.(${itemA},${itemB})`;
	const quickPath = `quick_add_items?select=id&id=in.(${quickA},${quickM})`;
	const preferencePath = `item_category_preferences?select=org_id,name_key,category&name_key=eq.${encodeURIComponent(key)}`;
	await scenario(
		"Administrator and member see only their household lists",
		async () => {
			rows(await api(await jwt(a), listPath), [listA]);
			rows(await api(await jwt(m), listPath), [listA]);
			rows(await api(await jwt(b), listPath), [listB]);
		},
	);
	await scenario("Shopping items isolated by active organization", async () => {
		rows(await api(await jwt(a), itemPath), [itemA]);
		rows(await api(await jwt(m), itemPath), [itemA]);
		rows(await api(await jwt(b), itemPath), [itemB]);
	});
	await scenario("Quick Adds isolated by genuine Clerk subject", async () => {
		rows(await api(await jwt(a), quickPath), [quickA]);
		rows(await api(await jwt(m), quickPath), [quickM]);
		rows(await api(await jwt(b), quickPath), []);
	});
	await scenario(
		"Category preferences scoped by active organization",
		async () => {
			for (const account of accounts) {
				const data = ok(await api(await jwt(account), preferencePath));
				check(
					data.length === 1 &&
						data[0].org_id === account.org &&
						data[0].name_key === key,
					"Unexpected visible preferences.",
				);
			}
		},
	);
	await scenario("Member can edit a household item", async () => {
		const data = ok(
			await patch(await jwt(m), "items", itemA, { completed: true }),
		);
		check(
			data.length === 1 && data[0].id === itemA && data[0].completed === true,
			"Member update failed.",
		);
	});
	await scenario(
		"Member quantity RPC accepts genuine Clerk token",
		async () => {
			const data = ok(
				await rpc(await jwt(m), "change_item_quantity", {
					p_item_id: itemA,
					p_delta: 1,
				}),
			);
			check(
				data.length === 1 && data[0].id === itemA && data[0].quantity === 3,
				"Expected quantity 3.",
			);
		},
	);
	await scenario(
		"Foreign item update and deletion affect zero rows",
		async () => {
			rows(await patch(await jwt(a), "items", itemB, { quantity: 10 }), []);
			rows(await remove(await jwt(a), "items", itemB), []);
			rows(await patch(await jwt(b), "items", itemA, { quantity: 10 }), []);
		},
	);
	await scenario(
		"Member cannot manage lists or delete household items",
		async () => {
			rows(await patch(await jwt(m), "lists", listA, { title: runId }), []);
			rows(await remove(await jwt(m), "items", itemA), []);
			denied(
				await rpc(await jwt(m), "delete_grocery_list", { p_list_id: listA }),
			);
		},
	);
	await scenario(
		"Administrator can create and delete a list with correct creator",
		async () => {
			const data = ok(
				await insert(await jwt(a), "lists", {
					org_id: orgA,
					title: extraTitle,
				}),
				201,
			);
			check(
				data.length === 1 &&
					data[0].created_by === admin &&
					data[0].org_id === orgA &&
					data[0].title === extraTitle,
				"Incorrect creator or household for created list.",
			);
			check(
				ok(
					await rpc(await jwt(a), "delete_grocery_list", {
						p_list_id: data[0].id,
					}),
				) === data[0].id,
				"List deletion did not return created ID.",
			);
		},
	);
	await scenario(
		"Administrator cannot delete another household list",
		async () => {
			const result = await rpc(await jwt(a), "delete_grocery_list", {
				p_list_id: listB,
			});
			denied(result, "P0001", [400]);
			check(
				result.data.message === "Shopping list not found.",
				"Unexpected foreign-list error.",
			);
		},
	);
	await scenario("Member cannot change category preferences", async () => {
		const path = `item_category_preferences?org_id=eq.${encodeURIComponent(orgA)}&name_key=eq.${encodeURIComponent(key)}`;
		const data = ok(
			await api(await jwt(m), path, {
				method: "PATCH",
				body: { category: "other" },
			}),
		);
		check(
			Array.isArray(data) && data.length === 0,
			"Member changed category preference.",
		);
		const stored = ok(await api(await jwt(a), preferencePath));
		check(
			stored.length === 1 && stored[0].category === "dairy",
			"Member attempt changed stored preference.",
		);
	});
	await scenario(
		"Administrator can update own category preference",
		async () => {
			const data = ok(
				await api(
					await jwt(a),
					"item_category_preferences?on_conflict=org_id,name_key",
					{
						method: "POST",
						prefer: "resolution=merge-duplicates,return=representation",
						body: { org_id: orgA, name_key: key, category: "other" },
					},
				),
				[200, 201],
			);
			check(
				data.length === 1 &&
					data[0].org_id === orgA &&
					data[0].name_key === key &&
					data[0].category === "other",
				"Preference upsert failed.",
			);
		},
	);
	await scenario("Member cannot modify another user's Quick Add", async () => {
		rows(
			await patch(await jwt(m), "quick_add_items", quickA, { quantity: 10 }),
			[],
		);
		rows(await remove(await jwt(m), "quick_add_items", quickA), []);
	});
	await scenario("Invalid Clerk signature rejected by local API", async () => {
		const valid = await jwt(a);
		rows(await api(valid, listPath), [listA]);
		check(
			(await api(corruptSignature(valid), listPath)).status === 401,
			"Tampered token was not rejected with HTTP 401.",
		);
	});
	await scenario(
		"New Clerk token preserves session and household access",
		async () => {
			const before = await getToken(a);
			// Ensure a later issuance second instead of requiring a distinct token in the same second.
			const wait = Math.max(
				0,
				(before.claims.iat + 1) * 1000 - Date.now() + 100,
			);
			check(wait < 5000, "Unexpected Clerk/local clock difference.");
			if (wait) await delay(wait);
			const after = await getToken(a, true);
			check(
				after.jwt !== before.jwt && after.claims.iat > before.claims.iat,
				"Expected freshly issued Clerk session token.",
			);
			rows(await api(after.jwt, listPath), [listA]);
		},
	);
	await scenario(
		"Independent database inspection confirms permitted and denied writes",
		async () => {
			const result = await sql(
				`select json_build_array((select quantity from public.items where id=${literal(itemA)}),(select completed from public.items where id=${literal(itemA)}),(select quantity from public.items where id=${literal(itemB)}),(select title from public.lists where id=${literal(listB)}),(select quantity from public.quick_add_items where id=${literal(quickA)}),(select category from public.item_category_preferences where org_id=${literal(orgA)} and name_key=${literal(key)}),(select category from public.item_category_preferences where org_id=${literal(orgB)} and name_key=${literal(key)}));`,
			);
			check(
				JSON.stringify(JSON.parse(result)) ===
					JSON.stringify([3, true, 3, runId, 2, "other", "bakery"]),
				"Unexpected final database state.",
			);
		},
	);
}

try {
	await initializeLocal();
	await loadConfiguration();
	console.log(`Local Clerk integration test run: ${runId}`);
	await run();
} catch (error) {
	failed++;
	console.error(`Clerk integration runner failed: ${safeMessage(error)}`);
} finally {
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
		`Clerk integration scenarios: ${passed} passed, ${failed} failed`,
	);
	if (failed) process.exitCode = 1;
}
