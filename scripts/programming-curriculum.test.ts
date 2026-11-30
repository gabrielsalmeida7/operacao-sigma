import assert from "node:assert/strict";
import { test } from "node:test";
import Database from "better-sqlite3";
import type { DatabaseClient } from "../src/lib/db/database";
import { MIGRATIONS } from "../src/lib/db/migrations";
import { CS101_FIRST_SESSION, CS101_SESSION_LINKS, FOUNDATIONS_GUIDE, STUDY_MATERIALS } from "../src/lib/study-materials";
import { evaluateAssessment, PROGRAMMING_COURSES } from "../src/lib/programming-plan";
import {
  completeProgrammingCourse,
  getProgrammingCurriculum,
  prepareProgrammingCurriculum,
  startProgrammingCourse,
} from "../src/lib/db/programming-curriculum";

const approved = { theory: 8, practice: 8, project: 8, defense: 8 };
const area = 2;

function testDatabase() {
  const database = new Database(":memory:");
  const db: DatabaseClient = {
    async select<T>(sql: string, bindings: unknown[] = []) {
      return database.prepare(sql).all(...bindings) as T;
    },
    async execute(sql, bindings = []) {
      return database.prepare(sql).run(...bindings);
    },
  };
  for (const sql of MIGRATIONS) database.exec(sql);
  database.exec("INSERT INTO LifeArea (id, name, slug, createdAt) VALUES (2, 'Programação', 'programacao', '2026-11-30')");
  return { db, database };
}

test("grade totaliza 880h e todos os pré-requisitos apontam para matérias anteriores", () => {
  assert.equal(PROGRAMMING_COURSES.reduce((sum, course) => sum + course.hours, 0), 880);
  const seen = new Set<string>();
  for (const { code, prerequisites } of PROGRAMMING_COURSES) {
    assert.ok(!seen.has(code), code);
    for (const dependency of prerequisites) assert.ok(seen.has(dependency), dependency);
    seen.add(code);
  }
  assert.ok(!PROGRAMMING_COURSES.find(({ code }) => code === "CAPSTONE")?.prerequisites.includes("LDM"));
});

test("todas as disciplinas da grade têm recorte e links HTTPS no catálogo", () => {
  const courses = PROGRAMMING_COURSES.map(({ code }) => code);
  assert.deepEqual(Object.keys(STUDY_MATERIALS).sort(), courses.sort());
  for (const [code, material] of Object.entries(STUDY_MATERIALS)) {
    assert.ok(material?.summary.trim(), code);
    assert.ok(material.sources.length, code);
    for (const [label, url] of material.sources) {
      assert.ok(label.trim(), code);
      assert.equal(new URL(url).protocol, "https:", code);
    }
  }
  assert.equal(Object.keys(FOUNDATIONS_GUIDE).length, 5);
  assert.equal(CS101_FIRST_SESSION.reduce((sum, step) => sum + step.minutes, 0), 120);
  assert.ok(CS101_SESSION_LINKS.some(([, url]) => url.endsWith("/0201-variaveis/")));
});

test("só libera a CS102 com aprovação comprovada na CS101, sem arredondar a média", async () => {
  const { db, database } = testDatabase();
  try {
    await prepareProgrammingCurriculum(db, area);
    const get = async (code: string) => (await getProgrammingCurriculum(db)).find((row) => row.courseCode === code)!;
    assert.equal((await get("CS101")).status, "active");
    assert.deepEqual((await get("CS102")).missing, ["CS101"]);
    await assert.rejects(startProgrammingCourse(db, (await get("CS102")).disciplineId), /pré-requisitos/);
    await assert.rejects(completeProgrammingCourse(db, "CS102", approved, "CS102/Evidências", true), /pré-requisitos/);

    assert.deepEqual(evaluateAssessment({ ...approved, theory: 7.99 }), { average: 7.998, passed: false });
    await assert.rejects(completeProgrammingCourse(db, "CS101", { ...approved, theory: 7.99 }, "CS101/Evidências", true), /média/);
    await assert.rejects(completeProgrammingCourse(db, "CS101", { ...approved, theory: 6.99, project: 10 }, "CS101/Evidências", true), /média/);
    await assert.rejects(completeProgrammingCourse(db, "CS101", approved, "", true), /evidências/);
    await assert.rejects(completeProgrammingCourse(db, "CS101", approved, "CS101/Evidências", false), /critérios/);

    await completeProgrammingCourse(db, "CS101", approved, "CS101/Evidências", true);
    await completeProgrammingCourse(db, "CS101", approved, "Outra referência", true);
    assert.equal((await get("CS101")).evidence, "CS101/Evidências");
    assert.equal((await get("CS102")).status, "available");
    assert.equal((await get("CS103")).status, "available");
    assert.equal((await get("CS104")).status, "locked");
    assert.equal((await get("SE201")).status, "locked");
    await startProgrammingCourse(db, (await get("CS102")).disciplineId);
    assert.equal((await get("CS102")).status, "active");
  } finally {
    database.close();
  }
});

test("incorpora os cadastros existentes sem perder sessões nem o vínculo de projeto", async () => {
  const { db, database } = testDatabase();
  try {
    database.exec(`
      INSERT INTO Discipline (id, name, slug, lifeAreaId, xp, createdAt) VALUES
        (12, 'CS101 — Lógica e pensamento computacional', 'programacao-cs101', 2, 42, '2026-11-30'),
        (13, 'CS102 — JavaScript e TypeScript', 'cs102-javascript-e-typescript', 2, 10, '2026-11-30');
      INSERT INTO Project (title, lifeAreaId, disciplineId, createdAt, updatedAt) VALUES
        ('Sigma Search Engine', 2, 12, '2026-11-30', '2026-11-30');
      INSERT INTO StudySession (startedAt, durationSec, disciplineId, lifeAreaId) VALUES
        ('2026-11-29', 1200, 12, 2), ('2026-11-30', 900, 13, 2);
    `);
    await prepareProgrammingCurriculum(db, area);
    await prepareProgrammingCurriculum(db, area);
    const rows = await getProgrammingCurriculum(db);
    assert.equal(rows.length, PROGRAMMING_COURSES.length);
    assert.equal(rows.find(({ courseCode }) => courseCode === "CS101")?.disciplineId, 12);
    assert.equal(rows.find(({ courseCode }) => courseCode === "CS102")?.disciplineId, 13);
    assert.equal(rows.find(({ courseCode }) => courseCode === "CS102")?.status, "locked");
    assert.deepEqual(database.prepare("SELECT disciplineId, durationSec FROM StudySession ORDER BY id").all(),
      [{ disciplineId: 12, durationSec: 1200 }, { disciplineId: 13, durationSec: 900 }]);
    assert.deepEqual(database.prepare("SELECT disciplineId FROM Project").all(), [{ disciplineId: 12 }]);
    assert.deepEqual(database.prepare("SELECT xp FROM Discipline WHERE id IN (12, 13) ORDER BY id").all(),
      [{ xp: 42 }, { xp: 10 }]);
    await completeProgrammingCourse(db, "CS101", approved, "CS101/Evidências", true);
    assert.equal((await getProgrammingCurriculum(db)).find(({ courseCode }) => courseCode === "CS102")?.status, "active");
  } finally {
    database.close();
  }
});
