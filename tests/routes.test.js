import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadEnvConfig } from "@next/env";

function loadTestEnvironment() {
  const originalNodeEnv = process.env.NODE_ENV;

  try {
    // Vitest uses NODE_ENV=test, so load the local development database config.
    process.env.NODE_ENV = "development";
    const { combinedEnv } = loadEnvConfig(process.cwd(), true);
    return { ...combinedEnv, ...process.env, NODE_ENV: "production" };
  } finally {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  }
}

const testEnvironment = loadTestEnvironment();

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
    if (!testEnvironment.DATABASE_URL) {
      throw new Error("DATABASE_URL é obrigatório para os testes E2E.");
    }

    execFileSync("npm", ["run", "build"], {
      stdio: "inherit",
      env: testEnvironment,
    });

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
      { stdio: "inherit", env: testEnvironment },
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

  it("retorna horário e métricas do PostgreSQL real", async () => {
    const response = await fetch(`${baseUrl}/api/v1/status`);
    const status = await response.json();

    expect(response.status).toBe(200);
    expect(
      Math.abs(Date.now() - Date.parse(status.current_datetime)),
    ).toBeLessThan(30_000);
    expect(status.database.version).toMatch(/^19\.0\b/);
    expect(status.database.max_connections).toBeGreaterThan(0);
    expect(status.database.open_connections).toBeGreaterThan(0);
    expect(status.database.open_connections).toBeLessThanOrEqual(
      status.database.max_connections,
    );
  });

  it("consulta o status do banco sem validar a resposta", async () => {
    await fetch(`${baseUrl}/api/v1/status`);
  });
});
