import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { request } from "node:http";
import { promisify } from "node:util";

const exec = promisify(execFile);
const project = "bastet-grocer";
const runId = `bght_${randomUUID().replaceAll("-", "")}`;
const orgA = `org_${runId}_a`;
const orgB = `org_${runId}_b`;
const emptyOrg = `org_${runId}_empty`;
const admin = `user_${runId}_admin`;
const member = `user_${runId}_member`;
const outsider = `user_${runId}_outsider`;
const listA = randomUUID();
const listB = randomUUID();
const itemA = randomUUID();
const itemB = randomUUID();
const quickA = randomUUID();
const quickM = randomUUID();
const name = `Milk ${runId.slice(-12)}`;
const key = name.toLowerCase();
let dockerPrefix;
let dbId;
let apiKey;
let secret;
let passed = 0;
let failed = 0;

function check(condition, message) {
	if (!condition) throw new Error(message);
}

async function command(file, args) {
	// Never print child output/errors: local status contains credentials.
	try {
		const { stdout } = await exec(file, args, { timeout: 30_000, maxBuffer: 2 * 1024 * 1024 });
		return stdout.trim();
	} catch {
		throw new Error(`Local ${file === "docker" ? "Docker" : "Supabase CLI"} command failed.`);
	}
}

async function docker(args) {
	return command("docker", [...(dockerPrefix ?? []), ...args]);
}

async function inspect(container) {
	const [info] = JSON.parse(await docker(["inspect", "--type", "container", container]));
	check(info.State.Running && /^[a-f0-9]{64}$/.test(info.Id), "Expected running local container.");
	return info;
}

async function initialize() {
	check(process.argv.slice(2).join(" ") === "--local-disposable" && process.argv.length === 3,
		"Explicitly confirm disposable local database with --local-disposable.");
	check(!process.env.DOCKER_HOST, "Unset DOCKER_HOST before running local tests.");
	const context = await docker(["context", "show"]);
	const endpoint = await docker(["context", "inspect", context, "--format", "{{.Endpoints.docker.Host}}"]);
	check(endpoint.startsWith("unix:///") || endpoint.startsWith("npipe:////./pipe/"), "Refusing non-local Docker context.");
	dockerPrefix = ["--context", context];
	const db = await inspect(`supabase_db_${project}`);
	check(/(?:^|\/)supabase\/postgres(?::|@|$)/.test(db.Config.Image), "Expected Supabase PostgreSQL image.");
	const gateway = await inspect(`supabase_kong_${project}`);
	check(/(?:^|\/)kong(?::|@|$)/.test(gateway.Config.Image), "Expected local Kong gateway image.");
	check(Object.keys(db.NetworkSettings.Networks).some((network) => Object.hasOwn(gateway.NetworkSettings.Networks, network)), "Gateway and database must share a Docker network.");
	const bindings = gateway.NetworkSettings.Ports["8000/tcp"] ?? [];
	check(bindings.some(({ HostIp, HostPort }) => HostPort === "54321" && ["0.0.0.0", "127.0.0.1", ""].includes(HostIp)), "Expected local gateway on IPv4 port 54321.");
	// Use the repository's already installed CLI only, never download anything.
	const args = ["exec", "--offline", "--", "supabase", "status", "-o", "json"];
	const raw = process.platform === "win32"
		? await command("cmd.exe", ["/d", "/s", "/c", "npm exec --offline -- supabase status -o json"])
		: await command("npm", args);
	let status;
	try { status = JSON.parse(raw); } catch { throw new Error("Local Supabase status did not return JSON."); }
	check(["http://127.0.0.1:54321", "http://localhost:54321"].includes(status.API_URL), "Refusing unexpected API URL.");
	apiKey = status.ANON_KEY;
	secret = status.JWT_SECRET;
	check(typeof apiKey === "string" && apiKey.split(".").length === 3 && typeof secret === "string" && secret.length >= 32,
		"Local CLI did not provide legacy ANON_KEY and JWT_SECRET. Do not substitute hosted keys.");
	const [header, payload, signature] = apiKey.split(".");
	const decode = (segment) => JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
	check(decode(header).alg === "HS256" && decode(payload).role === "anon" && signature === sign(`${header}.${payload}`), "Local anon key and signing secret do not match.");
	dbId = db.Id;
}

function sign(value) {
	return createHmac("sha256", secret).update(value).digest("base64url");
}
function token(claims, expired = false) {
	const now = Math.floor(Date.now() / 1000);
	const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
	const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ iss: "supabase", aud: "authenticated", iat: now - 120, exp: now + (expired ? -60 : 900), ...claims, role: "authenticated" })}`;
	return `${body}.${sign(body)}`;
}

function sql(statement) {
	return docker(["exec", "-e", "PGOPTIONS=-c statement_timeout=15000", dbId,
		"psql", "-X", "-w", "-qAt", "-h", "/var/run/postgresql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", statement]);
}
const literal = (value) => `'${String(value).replaceAll("'", "''")}'`;
const orgs = [orgA, orgB, emptyOrg].map(literal).join(",");
const users = [admin, member, outsider].map(literal).join(",");

async function seed() {
	await sql(`begin;
	insert into public.lists(id,org_id,title,created_by) values
	(${literal(listA)},${literal(orgA)},'Test A',${literal(admin)}),
	(${literal(listB)},${literal(orgB)},'Test B',${literal(outsider)});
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
	await sql(`begin; delete from public.item_category_preferences where org_id in (${orgs});
	delete from public.quick_add_items where user_id in (${users});
	delete from public.items where org_id in (${orgs});
	delete from public.lists where org_id in (${orgs}); commit;`);
	const remaining = await sql(`select (select count(*) from public.lists where org_id in (${orgs}))+
	(select count(*) from public.items where org_id in (${orgs}))+
	(select count(*) from public.item_category_preferences where org_id in (${orgs}))+
	(select count(*) from public.quick_add_items where user_id in (${users}));`);
	check(remaining === "0", "Committed fixture cleanup incomplete.");
	console.log("Committed HTTP test fixtures removed.");
}

// Native HTTP, fixed loopback only: no environment proxy, redirects or arbitrary URLs.
function api(jwt, path, { method = "GET", body, prefer = "return=representation" } = {}) {
	return new Promise((resolve, reject) => {
		const payload = body === undefined ? undefined : JSON.stringify(body);
		const req = request({ hostname: "127.0.0.1", port: 54321, agent: false, path: `/rest/v1/${path}`, method,
			headers: { apikey: apiKey, Authorization: `Bearer ${jwt ?? apiKey}`, Accept: "application/json", Prefer: prefer,
				...(payload === undefined ? {} : { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }) } }, (res) => {
			let raw = "";
			res.setEncoding("utf8");
			res.on("data", (chunk) => { raw += chunk; if (raw.length > 1_000_000) req.destroy(new Error("Response too large.")); });
			res.on("error", () => reject(new Error("Local HTTP response interrupted.")));
			res.on("end", () => {
				let data;
				try { data = raw ? JSON.parse(raw) : null; } catch { reject(new Error(`Non-JSON HTTP response (${res.statusCode}).`)); return; }
				resolve({ status: res.statusCode, data });
			});
		});
		const timer = setTimeout(() => req.destroy(new Error("HTTP deadline exceeded.")), 15_000);
		req.on("close", () => clearTimeout(timer));
		req.on("error", () => reject(new Error("Local HTTP request failed or timed out.")));
		req.end(payload);
	});
}

function ok(result, status = 200) {
	check(result.status === status, `Expected HTTP ${status}; got ${result.status} (${result.data?.code ?? "no code"}).`);
	return result.data;
}
function denied(result, code = "42501", statuses = [403]) {
	check(statuses.includes(result.status) && result.data?.code === code,
		`Expected HTTP ${statuses.join("/")} / ${code}; got ${result.status} / ${result.data?.code ?? "no code"}.`);
}
function business(result, message) {
	denied(result, "P0001", [400]);
	check(result.data.message === message, "Unexpected business-rule message.");
}
function rows(result, ids) {
	const data = ok(result);
	check(Array.isArray(data) && JSON.stringify(data.map((r) => r.id).sort()) === JSON.stringify([...ids].sort()), "Unexpected visible or affected row IDs.");
}
const rpc = (jwt, name, body = {}) => api(jwt, `rpc/${name}`, { method: "POST", body });
const patch = (jwt, table, id, body) => api(jwt, `${table}?id=eq.${id}`, { method: "PATCH", body });
const remove = (jwt, table, id) => api(jwt, `${table}?id=eq.${id}`, { method: "DELETE" });
const insert = (jwt, table, body) => api(jwt, table, { method: "POST", body });
async function scenario(label, fn) {
	try { await fn(); passed++; console.log(`PASS ${label}`); }
	catch (error) { failed++; console.error(`FAIL ${label}: ${error.message}`); }
}

async function run() {
	const a = token({ sub: admin, org_id: orgA, org_role: "org:admin" });
	const m = token({ sub: member, o: { id: orgA, rol: "member" } });
	const b = token({ sub: outsider, o: { id: orgB, rol: "admin" } });
	const noOrg = token({ sub: member });
	const viewer = token({ sub: member, o: { id: orgA, rol: "viewer" } });
	const expired = token({ sub: admin, org_id: orgA, org_role: "org:admin" }, true);
	const invalid = `${a.slice(0, a.lastIndexOf(".") + 1)}${"A".repeat(43)}`;
	// Positive control before committing any fixtures. If local JWT support is unavailable, stop.
	const categories = ok(await api(a, "item_categories?select=value&value=eq.dairy"));
	check(categories.length === 1 && categories[0].value === "dairy", "Authenticated API preflight failed; check local migrations and JWT support.");
	await seed();
	await scenario("Anonymous table access denied", async () => {
		for (const table of ["lists", "items", "quick_add_items", "item_category_preferences", "item_categories"]) {
			denied(await api(null, `${table}?select=*&limit=1`), "42501", [401, 403]);
		}
	});
	await scenario("Anonymous initialization RPC denied", async () => denied(await rpc(null, "ensure_default_list"), "42501", [401, 403]));
	await scenario("Invalid JWT signature rejected", async () => check((await api(invalid, "lists?limit=1")).status === 401, "Invalid JWT was not rejected with 401."));
	await scenario("Expired JWT rejected", async () => check((await api(expired, "lists?limit=1")).status === 401, "Expired JWT was not rejected with 401."));
	await scenario("Admin and member list reads scoped without org filter", async () => { rows(await api(a, "lists?select=id"), [listA]); rows(await api(m, "lists?select=id"), [listA]); });
	await scenario("Other household sees only own lists and items", async () => { rows(await api(b, "lists?select=id"), [listB]); rows(await api(b, "items?select=id"), [itemB]); });
	await scenario("Member item reads scoped without org filter", async () => rows(await api(m, "items?select=id"), [itemA]));
	await scenario("Quick Adds personal even within same household", async () => { rows(await api(a, "quick_add_items?select=id"), [quickA]); rows(await api(m, "quick_add_items?select=id"), [quickM]); rows(await api(b, "quick_add_items?select=id"), []); });
	await scenario("Category preferences isolated by household", async () => { for (const [jwt, org] of [[a, orgA], [m, orgA], [b, orgB]]) { const data = ok(await api(jwt, "item_category_preferences?select=org_id,name_key")); check(data.length === 1 && data[0].org_id === org && data[0].name_key === key, "Unexpected visible preferences."); } });
	await scenario("No active household hides lists and items but retains own Quick Add", async () => { rows(await api(noOrg, "lists?select=id"), []); rows(await api(noOrg, "items?select=id"), []); rows(await api(noOrg, "quick_add_items?select=id"), [quickM]); denied(await rpc(noOrg, "ensure_default_list")); });
	await scenario("Member can update own household item", async () => { const data = ok(await patch(m, "items", itemA, { completed: true })); check(data.length === 1 && data[0].id === itemA && data[0].completed === true, "Expected completed own item."); });
	await scenario("Member quantity RPC succeeds", async () => { const data = ok(await rpc(m, "change_item_quantity", { p_item_id: itemA, p_delta: 1 })); check(data.length === 1 && data[0].quantity === 3, "Expected quantity 3."); });
	await scenario("Cross-household item update and delete affect zero rows", async () => { rows(await patch(a, "items", itemB, { quantity: 10 }), []); rows(await remove(a, "items", itemB), []); });
	await scenario("Cross-household item RPC cannot access foreign row", async () => business(await rpc(m, "change_item_quantity", { p_item_id: itemB, p_delta: 1 }), "Item not found."));
	await scenario("Member cannot delete household item", async () => rows(await remove(m, "items", itemA), []));
	await scenario("Member cannot create, rename or delete lists", async () => { denied(await insert(m, "lists", { org_id: orgA, title: "Denied" })); rows(await patch(m, "lists", listA, { title: "Denied" }), []); denied(await rpc(m, "delete_grocery_list", { p_list_id: listA })); });
	await scenario("Admin creates, renames and deletes additional list through RPC", async () => { const data = ok(await insert(a, "lists", { org_id: orgA, title: "Extra" }), 201); check(data.length === 1 && data[0].created_by === admin, "Expected database-owned creator."); const id = data[0].id; rows(await patch(a, "lists", id, { title: "Renamed" }), [id]); check(ok(await rpc(a, "delete_grocery_list", { p_list_id: id })) === id, "Expected deleted list ID."); });
	await scenario("Admin cannot bypass list deletion RPC or delete final list", async () => { denied(await remove(a, "lists", listA)); business(await rpc(a, "delete_grocery_list", { p_list_id: listA }), "Every household needs at least one shopping list."); });
	await scenario("Admin cannot delete a foreign list via security-definer RPC", async () => business(await rpc(a, "delete_grocery_list", { p_list_id: listB }), "Shopping list not found."));
	await scenario("Member cannot update category preferences", async () => { denied(await insert(m, "item_category_preferences", { org_id: orgA, name_key: "denied", category: "other" })); check(ok(await api(m, `item_category_preferences?org_id=eq.${orgA}&name_key=eq.${key}`, { method: "PATCH", body: { category: "other" } })).length === 0, "Member updated preference."); });
	await scenario("Admin merge upsert updates own preference", async () => { const data = ok(await api(a, "item_category_preferences?on_conflict=org_id,name_key", { method: "POST", prefer: "resolution=merge-duplicates,return=representation", body: { org_id: orgA, name_key: key, category: "other" } }), 201); check(data.length === 1 && data[0].category === "other", "Preference upsert failed."); });
	await scenario("Foreign preference upsert denied", async () => denied(await api(a, "item_category_preferences?on_conflict=org_id,name_key", { method: "POST", prefer: "resolution=merge-duplicates,return=representation", body: { org_id: orgB, name_key: key, category: "other" } })));
	await scenario("Other user's Quick Add cannot be changed or removed", async () => { rows(await patch(m, "quick_add_items", quickA, { quantity: 10 }), []); rows(await remove(m, "quick_add_items", quickA), []); business(await rpc(m, "change_quick_add_quantity", { p_item_id: quickA, p_delta: 1 }), "Quick add item not found."); });
	await scenario("Protected ownership and metadata columns reject writes", async () => { denied(await patch(a, "items", itemA, { org_id: orgB })); denied(await patch(a, "quick_add_items", quickA, { user_id: member })); denied(await patch(a, "lists", listA, { created_by: member })); });
	await scenario("Unsupported role cannot mutate items or initialize lists", async () => { rows(await patch(viewer, "items", itemA, { quantity: 10 }), []); denied(await rpc(viewer, "ensure_default_list")); });
	await scenario("Default list RPC initializes an empty household", async () => { const jwt = token({ sub: member, o: { id: emptyOrg, rol: "member" } }); const first = ok(await rpc(jwt, "ensure_default_list")); const second = ok(await rpc(jwt, "ensure_default_list")); check(first.length === 1 && first[0].id === second[0]?.id, "Default initialization not idempotent."); rows(await api(jwt, "lists?select=id"), [first[0].id]); });
	await scenario("Quick Add transfer cannot reach another household", async () => business(await rpc(m, "add_quick_add_to_list", { p_quick_add_id: quickM, p_list_id: listB }), "List not found."));
	await scenario("Member can transfer own Quick Add to own household", async () => {
		const result = ok(await rpc(m, "add_quick_add_to_list", { p_quick_add_id: quickM, p_list_id: listA }));
		check(result.length === 1 && result[0].id === itemA && result[0].quantity === 7 && result[0].completed === false, "Expected merged quantity and incomplete item.");
		const personal = ok(await api(m, `quick_add_items?id=eq.${quickM}&select=quantity`));
		check(personal.length === 1 && personal[0].quantity === 4, "Personal Quick Add changed after transfer.");
	});
	await scenario("Independent owner inspection confirms foreign rows unchanged", async () => {
		const actual = await sql(`select json_build_array((select quantity from public.items where id=${literal(itemB)}),(select title from public.lists where id=${literal(listB)}),(select category from public.item_category_preferences where org_id=${literal(orgB)} and name_key=${literal(key)}),(select quantity from public.quick_add_items where id=${literal(quickA)}),(select quantity from public.items where id=${literal(itemA)}));`);
		assert.deepEqual(JSON.parse(actual), [3, "Test B", "bakery", 2, 7]);
	});
}

try {
	await initialize();
	console.log(`Local HTTP test run: ${runId}`);
	await run();
} catch (error) {
	failed++;
	console.error(`HTTP runner failed: ${error.message}`);
} finally {
	if (dbId) {
		try { await cleanup(); } catch (error) { failed++; console.error(`Cleanup failed for ${runId}: ${error.message}`); }
	}
	console.log(`HTTP scenarios: ${passed} passed, ${failed} failed`);
	if (failed) process.exitCode = 1;
}
