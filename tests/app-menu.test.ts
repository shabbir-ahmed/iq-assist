import test from "node:test";
import assert from "node:assert/strict";
import {appMenuTemplate,menuState,type AppCommand} from "../src/app-menu";
const base={phase:"idle" as const,pendingStart:false,view:"full" as const,pickerOpen:false,fullScreen:false,ready:true,quitting:false};
test("view menu checks mirror actual mode and only the other mode is enabled",()=>{
    const full=menuState(base);assert.deepEqual(full.full,{enabled:false,checked:true});assert.deepEqual(full.compact,{enabled:true,checked:false});
    const compact=menuState({...base,view:"compact"});assert.deepEqual(compact.compact,{enabled:false,checked:true});assert.deepEqual(compact.full,{enabled:true,checked:false});
});
test("Stop covers validation and all active startup states, but not idle, stopped or teardown",()=>{
    assert.equal(menuState({...base,pendingStart:true}).stop.enabled,true);
    for(const phase of ["starting","waiting-audio","listening"] as const)assert.equal(menuState({...base,phase}).stop.enabled,true);
    for(const phase of ["idle","stopped","error","stopping"] as const)assert.equal(menuState({...base,phase}).stop.enabled,false);
    assert.equal(menuState({...base,pendingStart:true,phase:"stopping"}).stop.enabled,false);
});
test("modal/full-screen guards disable view changes without disabling an active Stop",()=>{
    for(const patch of [{pickerOpen:true},{fullScreen:true}]){
        const state=menuState({...base,...patch,phase:"listening"});assert.equal(state.compact.enabled,false);assert.equal(state.full.enabled,false);assert.equal(state.stop.enabled,true);
    }
});
test("quitting or a destroyed renderer disables every custom command",()=>{
    for(const patch of [{quitting:true},{ready:false}])assert.ok(Object.values(menuState({...base,...patch,pendingStart:true})).every(x=>!x.enabled));
});
test("native command shortcuts are unique, preserve standard menu roles and expose no Start action",()=>{
    const seen:AppCommand[]=[],template=appMenuTemplate(command=>seen.push(command));
    const commands=template.flatMap(item=>Array.isArray(item.submenu)?item.submenu:[]).filter(item=>item.id);
    assert.equal(commands.length,3);assert.equal(new Set(commands.map(item=>item.accelerator)).size,3);
    assert.deepEqual(commands.map(item=>item.id),["view-compact","view-full","session-stop"]);
    for(const item of commands)item.click?.(null as never,null as never,null as never);
    assert.deepEqual(seen,["compact","full","stop"]);assert.equal(template[0].role,"appMenu");
    assert.ok(template.some(item=>item.role==="editMenu"));assert.ok(template.some(item=>item.role==="windowMenu"));
});
