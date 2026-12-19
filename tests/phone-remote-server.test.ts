import assert from "node:assert/strict";
import test from "node:test";
import { addressForPhone } from "@/lib/server/phone-remote";
import { linkDevices, takeLinkDevices, updateLinkDevice } from "@/lib/tv-link/devices";

const at = (protocol: string, hostname: string, port = "") => ({ protocol, hostname, port });

test("the address for the iPhone is the one a phone can open over http", () => {
  const home = ["192.168.1.5:8787"];
  assert.equal(addressForPhone(at("http:", "192.168.1.9", "8787"), home), "192.168.1.9:8787");
  assert.equal(addressForPhone(at("http:", "nas.local"), home), "nas.local:80");
  assert.equal(addressForPhone(at("http:", "localhost", "8787"), home), home[0]);
  assert.equal(addressForPhone(at("https:", "pier.example.com"), home), home[0]);
  assert.equal(addressForPhone(at("http:", "127.0.0.1", "8787"), []), null);
});

test("the list follows the server and keeps what was chosen here", () => {
  const phone = (id: string, hash: string) => ({ id, name: id, tokenHash: hash.repeat(64), pairedAt: 1, profile: "me" });
  takeLinkDevices([phone("one", "a"), phone("two", "b"), { id: "broken" }]);
  assert.deepEqual(linkDevices().map((d) => d.id), ["one", "two"]);
  updateLinkDevice("one", { sync: false });
  takeLinkDevices([phone("one", "a")]);
  assert.deepEqual(linkDevices().map((d) => [d.id, d.sync]), [["one", false]]);
  // Paired again: a new token, and nothing left from before.
  takeLinkDevices([phone("one", "c")]);
  assert.equal(linkDevices()[0].sync, undefined);
});
