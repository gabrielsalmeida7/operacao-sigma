import assert from "node:assert/strict";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { initializeDatabase } from "../server/database";
import { studyRoutes } from "../server/web-study";
import type { WebStudyState } from "../src/lib/web-study";

test("gestão de Concursos preserva voltas e separa o ciclo misto", async ()=>{
  const temp=await realpath(tmpdir());
  const dir=await mkdtemp(join(temp,"sigma-contests-controls-"));
  const {client}=await initializeDatabase(dir);
  const app=studyRoutes(client);
  async function send(path:string,body?:object,status=200) {
    const response=await app.request(path,body ? {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)} : {});
    const result=await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  const state=async()=>await send("/") as WebStudyState;
  const cycle=async()=>{const value=(await state()).contests.cycle;assert.ok(value);return value;};
  try{
    const fields={name:"Direito de teste",blockMinutes:45,cycleState:"ACTIVE",studyPhase:"PDF",included:true,theoryComplete:false};
    const {id:subject}=await send("/subjects",fields,201);
    await send("/subjects",fields,409);
    await send("/subjects",{...fields,id:subject,studyPhase:"QUESTIONS",theoryComplete:true});
    assert.equal((await state()).contests.subjects.find(({id})=>id===subject)?.studyPhase,"QUESTIONS");
    const other=(await state()).contests.subjects.find(({id})=>id!==subject)!;
    const {id:edital}=await send("/editals",{name:"Edital teste",examDate:"2027-10-01",subjectIds:[subject,other.id]},201);
    await send("/cycles",{editalId:edital,sessionMinutes:50});
    await send("/editals/"+edital+"/visibility",{active:false});
    const archived=(await state()).contests;
    assert.equal(archived.editals.some(({id})=>id===edital),false);
    assert.ok(archived.archivedEditals.some(({id})=>id===edital));
    assert.equal(archived.cycle?.editalId,edital);
    await send("/editals/"+edital+"/visibility",{active:true});

    const first=await cycle(), root="/cycles/"+first.id;
    await send(root+"/block",{revision:first.updatedAt,action:"select",blockId:first.blocks[1]!.id});
    const jumped=await cycle();
    assert.equal(jumped.currentBlockNumber,2);
    await send(root+"/complete",{revision:jumped.updatedAt,block:2,lap:1});
    const gap=await cycle();
    assert.equal(gap.currentBlockNumber,1);
    assert.equal(gap.currentLap,1);
    await send(root+"/block",{revision:gap.updatedAt,action:"edit",blockId:gap.blocks[1]!.id,blockType:"REVIEW",disciplineId:null},409);
    await send(root+"/complete",{revision:gap.updatedAt,block:1,lap:1});
    const next=await cycle();
    assert.equal(next.currentLap,2);
    await send(root+"/block",{revision:next.updatedAt,action:"edit",blockId:next.blocks[0]!.id,blockType:"REVIEW",disciplineId:other.id});
    const edited=await cycle();
    assert.equal(edited.blocks[0]?.blockType,"REVIEW");
    await send("/tqr/start",{cycleId:edited.id,blockId:edited.blocks[0]!.id,revision:edited.updatedAt},409);
    const initialHistory=await send("/cycles/history");
    assert.equal(initialHistory.versions.find((row:{blockNumber:number})=>row.blockNumber===1)?.title,fields.name);
    await send("/cycles/mixed",{kind:"mock",disciplineId:subject,minutes:30,resolved:10,correct:8,note:"Simulado demonstrativo"},201);
    const unchanged=await cycle();
    assert.equal(unchanged.currentBlockNumber,edited.currentBlockNumber);
    assert.equal(unchanged.currentLap,edited.currentLap);
    assert.equal((await send("/cycles/history")).mixed[0].correct,8);
    assert.ok((await state()).questions.some((row)=>row.isSimulado===1 && row.resolvedCount===10));
    assert.ok((await state()).history.some((row)=>row.durationSec===1800));
  } finally {
    client.close();
    const target=await realpath(dir);
    if(target.startsWith(join(temp,"sigma-contests-controls-")))await rm(target,{recursive:true,force:true});
  }
});
