// Tests for the dashboard's pure helpers, lifted out of dashboard.html. Needs only Node:  node tests/test_dashboard.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "..", "dashboard.html"), "utf8").replace(/\r\n/g, "\n");
// a whole top-level function, or a top-level const (to the first line that ends its statement)
const fn = name => { const m = html.match(new RegExp("^(?:async )?function " + name + "[(].*?^}", "ms")); assert(m, name + " not found"); return m[0]; };
const konst = name => { const m = html.match(new RegExp("^const " + name + " = .*?;$", "ms")); assert(m, name + " not found"); return m[0]; };
const load = (code, names) => new Function(code + "; return {" + names.join(",") + "};")();

// ---- searching by hardware address ----
const {macQuery} = load(fn("macQuery"), ["macQuery"]);
// every common way of writing a hardware address comes down to the same bare hex
for (const q of ["aa-bb-cc-dd-ee-ff", "aa:bb:cc:dd:ee:ff", "aabb.ccdd.eeff", "aabbccddeeff", "aa bb cc dd ee ff"]) assert.strictEqual(macQuery(q), "aabbccddeeff", q);
assert.strictEqual(macQuery("94-e6-86"), "94e686");          // part of one, as copied from the Deco app
assert.strictEqual(macQuery("0011.2233.4455"), "001122334455");
// things that are not hardware addresses are left to the ordinary text search
for (const q of ["192.168.68.52", "192.168", "cafe", "deco", "living room", "", "zz:zz"]) assert.strictEqual(macQuery(q), null, q);

// ---- which picture a device gets ----
const {kindOf} = load(konst("KINDS") + fn("kindOf"), ["kindOf"]);
const kind = d => kindOf({label:"", deco_name:"", mdns:"", hostname:"", hint:"", vendor:"", infra:"", ...d});
assert.strictEqual(kind({infra:"mesh", label:"Office TV"}), "router");                 // what it is on the network comes first
assert.strictEqual(kind({label:"Living room TV"}), "tv");
assert.strictEqual(kind({deco_name:"Xbox"}), "console");
assert.strictEqual(kind({hostname:"Doorbell"}), "camera");
assert.strictEqual(kind({label:"Hallway plug"}), "home");
assert.strictEqual(kind({hint:"Apple device (iPhone, iPad or Mac)"}), "phone");        // a guess that lists several things: a phone is likeliest
assert.strictEqual(kind({vendor:"Raspberry Pi Trading Ltd"}), "computer");
assert.strictEqual(kind({label:"Thing", hint:"Printer"}), "printer");                  // its name says nothing, so the guess decides
assert.strictEqual(kind({}), "unknown");

// ---- words for what the Deco reports ----
const {connName, nodeName} = load(konst("CONN") + konst("connName") + konst("nodeName"), ["connName", "nodeName"]);
assert.strictEqual(connName("band2_4"), "Wi-Fi 2.4 GHz");
assert.strictEqual(connName("something-new"), "something-new");                         // never hidden, even if not yet known
assert.strictEqual(connName(""), "");
assert.strictEqual(nodeName({node:"Office"}), "Office Deco");
assert.strictEqual(nodeName({node:"Upstairs deco"}), "Upstairs deco");
assert.strictEqual(nodeName({}), "");

// ---- which entries in the to-do list are security warnings ----
const {urgentKind} = load(konst("urgentKind"), ["urgentKind"]);
assert.deepStrictEqual(["impostor", "threat", "new", "silent", "tracking"].map(kind => urgentKind({kind})), [true, true, false, false, false]);

// ---- "how long ago", as shown all over the page ----
const {ago} = load(fn("ago"), ["ago"]);
const secs = n => Date.now() / 1000 - n;
assert.strictEqual(ago(0), "never");
assert.strictEqual(ago(secs(30)), "just now");
assert.strictEqual(ago(secs(600)), "10 min ago");
assert.strictEqual(ago(secs(3 * 3600)), "3 h ago");

// ---- how long a device was online ----
const {dur, onlineIn, presenceDays, presenceSay} = load(fn("dur") + fn("onlineIn") + fn("presenceDays") + fn("presenceSay"),
  ["dur", "onlineIn", "presenceDays", "presenceSay"]);
assert.strictEqual(dur(20), "under a minute");
assert.strictEqual(dur(45 * 60), "45 min");
assert.strictEqual(dur(3 * 3600 + 12 * 60), "3 h 12 min");
assert.strictEqual(dur(2 * 3600), "2 h");
assert.strictEqual(dur(52 * 3600), "2 d 4 h");
assert.strictEqual(dur(7 * 86400), "7 d");
const H = 3600, segs = [[0, 10 * H, 1], [10 * H, 12 * H, null], [12 * H, 20 * H, 0], [20 * H, 24 * H, 1]];
assert.deepStrictEqual(onlineIn(segs, 0, 24 * H), {on: 14 * H, unknown: 2 * H});
assert.deepStrictEqual(onlineIn(segs, 9 * H, 11 * H), {on: H, unknown: H});   // only the part inside the window counts
// days run midnight to midnight where the browser is: build the times from local dates so this holds in any time zone
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m) / 1000;
const now = at(21, 15);                                                         // 3 PM on the 21st
const week = presenceDays([[at(19, 8), at(20, 18), 1], [at(20, 18), at(21, 9), 0], [at(21, 9), now, 1]], now, 3, at(19, 6));
assert.deepStrictEqual(week.map(d => d.on / H), [6, 18, 16]);                  // today so far, yesterday, the day before
const today = week[0].parts;
assert.strictEqual(today[today.length - 1].st, "later");                        // the rest of today has not happened
assert.ok(Math.abs(today[today.length - 1].left - 15 / 24) < 1e-9);
assert.strictEqual(week[2].parts[0].st, "later");                               // before lanledger first saw it: blank
assert.ok(Math.abs(week[2].parts[0].width - 6 / 24) < 1e-9);
assert.ok(week.every(d => d.parts.every(x => x.st !== 0)));                     // offline is the bar itself, not drawn
assert.strictEqual(presenceSay({online:true, exact:true, since:now - 3 * H}, now), "Online for 3 h");
assert.strictEqual(presenceSay({online:false, exact:false, since:now - 30 * 86400}, now), "Offline for more than 30 d");

console.log("dashboard helpers ok");
