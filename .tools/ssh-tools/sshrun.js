// SSH helper: exec commands / upload files to 47.93.42.195 via CONNECT proxy
// Usage:
//   node sshrun.js exec '<shell command>'
//   node sshrun.js put <localFile> <remotePath>
const { Client } = require("ssh2");
const http = require("http");
const fs = require("fs");

const HOST = "47.93.42.195";
const USER = "root";
const PASS = "123@LHQlhq";
const PROXY_PORT = 18080; // local CONNECT proxy for egress

function connect() {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: "127.0.0.1",
      port: PROXY_PORT,
      method: "CONNECT",
      path: HOST + ":22",
    });
    req.on("connect", (res, socket) => {
      const conn = new Client();
      conn.on("ready", () => resolve(conn));
      conn.on("error", reject);
      conn.connect({ sock: socket, username: USER, password: PASS, readyTimeout: 30000 });
    });
    req.on("error", reject);
    req.end();
  });
}

(async () => {
  const mode = process.argv[2];
  const conn = await connect();
  if (mode === "exec") {
    const cmd = process.argv[3];
    conn.exec(cmd, (err, stream) => {
      if (err) throw err;
      let out = "";
      stream.on("data", (d) => (out += d.toString()));
      stream.stderr.on("data", (d) => (out += d.toString()));
      stream.on("close", (code) => {
        console.log(out.trim());
        conn.end();
        process.exit(code);
      });
    });
  } else if (mode === "put") {
    const [local, remote] = [process.argv[3], process.argv[4]];
    conn.sftp((err, sftp) => {
      if (err) throw err;
      sftp.fastPut(local, remote, (e) => {
        if (e) throw e;
        console.log(`put ${local} -> ${remote}`);
        conn.end();
      });
    });
  } else {
    console.error("unknown mode");
    process.exit(1);
  }
})().catch((e) => {
  console.error("SSH ERROR:", e.message);
  process.exit(1);
});
