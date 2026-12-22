import assert from "node:assert/strict";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { initializeDatabase } from "../server/database";
import { studyRoutes } from "../server/web-study";
import type { WebProgrammingProjects } from "../src/lib/web-projects";

test("projetos de Programação reaproveitam Project e Quest e protegem outras áreas", async () => {
  const temp = await realpath(tmpdir());
  const dir = await mkdtemp(join(temp, "sigma-projects-"));
  let database = await initializeDatabase(dir);
  let app = studyRoutes(database.client);
  async function send(path: string, body?: object, status = 200) {
    const response = await app.request(path, body ? {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    } : {});
    const data = await response.json();
    assert.equal(response.status, status, path + " " + JSON.stringify(data));
    return data;
  }
  const list = async () => await send("/projects") as WebProgrammingProjects;
  try {
    const [area] = await database.client.select<{ id: number }[]>("SELECT id FROM LifeArea WHERE slug='concurso'");
    const [course] = await database.client.select<{ disciplineId: number }[]>("SELECT disciplineId FROM ProgrammingCourseProgress WHERE courseCode='CS101'");
    assert.ok(area && course);
    const now = new Date().toISOString();
    await database.client.execute("INSERT INTO Project (title,lifeAreaId,createdAt,updatedAt) VALUES ('Projeto de concurso',?,?,?)", [area.id,now,now]);
    await database.client.execute("INSERT INTO Project (title,disciplineId,createdAt,updatedAt) VALUES ('Projeto importado',?,?,?)", [course.disciplineId,now,now]);
    const [foreign] = await database.client.select<{ id: number }[]>("SELECT id FROM Project WHERE title='Projeto de concurso'");
    assert.ok(foreign);
    const initial = await list();
    assert.ok(initial.courses.some((item) => item.courseCode === "CS101"));
    assert.ok(initial.projects.some((project) => project.title === "Projeto importado"));
    assert.ok(!initial.projects.some((project) => project.id === foreign.id));

    const fields = { title: "Projeto de estudo", courseCode: "CS101", description: "Entrega inicial", dueDate: "2027-02-10", priority: "HIGH" };
    await send("/projects", { ...fields, id: foreign.id }, 404);
    await send("/projects/" + foreign.id + "/tasks", { title: "Fora da área" }, 404);
    await send("/projects", { ...fields, courseCode: "concurso-" + area.id }, 400);
    await send("/projects", { ...fields, dueDate: "2027-02-30" }, 400);
    const { id } = await send("/projects", fields, 201);
    const root = "/projects/" + id;
    const { id: task1 } = await send(root + "/tasks", { title: "Planejar" }, 201);
    const { id: task2 } = await send(root + "/tasks", { title: "Implementar" }, 201);
    const { id: otherId } = await send("/projects", { title: "Outro projeto" }, 201);
    await send("/projects/" + otherId + "/tasks/" + task1 + "/status", { completed: true }, 404);
    await send(root + "/status", { completed: true }, 409);
    await send(root + "/tasks", { id: task2, title: "Implementar e validar" });
    await send(root + "/tasks/" + task1 + "/status", { completed: true });
    await send(root + "/tasks/" + task1 + "/status", { completed: true });
    assert.equal((await list()).projects.find((project) => project.id === id)?.status, "IN_PROGRESS");
    await send(root + "/tasks/" + task2 + "/status", { completed: true });
    await send(root + "/status", { completed: true });
    await send(root + "/tasks/" + task2 + "/status", { completed: false }, 409);
    await send(root + "/tasks", { title: "Extra" }, 409);

    database.client.close();
    database = await initializeDatabase(dir);
    app = studyRoutes(database.client);
    const saved = (await list()).projects.find((project) => project.id === id);
    assert.equal(saved?.status, "DONE");
    assert.ok(saved?.completedAt);
    assert.deepEqual(saved?.tasks.map(({ status }) => status), ["DONE", "DONE"]);
    assert.equal(saved?.tasks[1]?.title, "Implementar e validar");
    assert.equal(saved?.courseCode, "CS101");
    await send("/projects", { ...fields, id, title: "Projeto revisado", dueDate: "", courseCode: "" });
    await send(root + "/status", { completed: false });
    await send(root + "/tasks/" + task2 + "/status", { completed: false });
    const reopened = (await list()).projects.find((project) => project.id === id);
    assert.equal(reopened?.status, "IN_PROGRESS");
    assert.equal(reopened?.completedAt, null);
    assert.equal(reopened?.title, "Projeto revisado");
    assert.equal(reopened?.courseCode, null);
    assert.equal(reopened?.dueDate, null);
    assert.equal(reopened?.tasks[1]?.status, "NOT_STARTED");
    assert.deepEqual(await database.client.select("SELECT COUNT(*) AS count FROM XpEvent"), [{ count: 0 }]);
  } finally {
    database.client.close();
    const target = await realpath(dir);
    if (target.startsWith(join(temp, "sigma-projects-"))) await rm(target, { recursive: true, force: true });
  }
});
