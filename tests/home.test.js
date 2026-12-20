import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let serverProcess;
let baseUrl;

async function getAvailablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Não foi possível obter uma porta livre.");
  }

  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });

  return address.port;
}

async function waitForServer(url) {
  const deadline = Date.now() + 60_000;

  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null) {
      throw new Error("O servidor de produção encerrou antes de iniciar.");
    }

    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(1_000),
      });
      await response.body?.cancel();
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  throw new Error("O servidor de produção não iniciou a tempo.");
}

async function stopServer() {
  if (!serverProcess || serverProcess.exitCode !== null) {
    return;
  }

  const exited = once(serverProcess, "exit");
  serverProcess.kill("SIGTERM");

  const forceStop = setTimeout(() => {
    if (serverProcess.exitCode === null) {
      serverProcess.kill("SIGKILL");
    }
  }, 5_000);
  forceStop.unref();

  await exited;
  clearTimeout(forceStop);
  serverProcess = undefined;
}

describe("servidor de produção", () => {
  beforeAll(async () => {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });

    const port = await getAvailablePort();
    baseUrl = `http://127.0.0.1:${port}`;
    serverProcess = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        `${port}`,
      ],
      { stdio: "ignore" },
    );

    try {
      await waitForServer(baseUrl);
    } catch (error) {
      await stopServer();
      throw error;
    }
  }, 180_000);

  afterAll(stopServer);

  it("retorna 200 na home e exibe Em Construção", async () => {
    const response = await fetch(baseUrl);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toMatch(/<h1\b[^>]*>\s*Em construção\s*<\/h1>/i);
  });

  it("retorna 404 para um endereço inexistente", async () => {
    const response = await fetch(`${baseUrl}/endereco-que-nao-existe`);

    expect(response.status).toBe(404);
  });
});
