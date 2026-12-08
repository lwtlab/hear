// Inspect mandatory PE imports without executing the binary or trusting the SDK PATH.
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {join,dirname,relative} from 'node:path';
import assert from 'node:assert/strict';
export function peImports(bytes){
 if(bytes.length<64||bytes.toString('ascii',0,2)!=='MZ')return [];
 const pe=bytes.readUInt32LE(60);assert(pe+24<=bytes.length&&bytes.toString('ascii',pe,pe+4)==='PE\0\0','Invalid PE header');
 const sections=bytes.readUInt16LE(pe+6),optionalSize=bytes.readUInt16LE(pe+20),optional=pe+24;
 const magic=bytes.readUInt16LE(optional);assert([0x10b,0x20b].includes(magic),'Unsupported PE optional header');
 const directory=optional+(magic===0x20b?112:96);const importsRva=bytes.readUInt32LE(directory+8);
 if(!importsRva)return [];
 const table=optional+optionalSize;assert(table+sections*40<=bytes.length,'Truncated PE sections');
 const offset=rva=>{
  for(let i=0;i<sections;i++){const s=table+i*40,start=bytes.readUInt32LE(s+12),size=bytes.readUInt32LE(s+16);if(rva>=start&&rva<start+size){const raw=bytes.readUInt32LE(s+20)+rva-start;assert(raw<bytes.length);return raw;}}
  throw Error('PE import RVA outside raw sections');
 };
 const names=[];let descriptor=offset(importsRva);
 for(let i=0;i<4096;i++,descriptor+=20){
  assert(descriptor+20<=bytes.length,'Truncated PE imports');
  if(bytes.subarray(descriptor,descriptor+20).every(b=>b===0))return names;
  const name=offset(bytes.readUInt32LE(descriptor+12)),end=bytes.indexOf(0,name);assert(end>=name&&end-name<260,'Invalid PE import name');
  const value=bytes.toString('ascii',name,end);assert(/^[a-zA-Z0-9_.-]+\.dll$/i.test(value),'Unsafe PE import name');names.push(value);
 }
 throw Error('Unterminated PE import table');
}
export function verifyWindowsDependencyClosure(root){
 assert.equal(process.platform,'win32');
 const system32=join(process.env.SystemRoot,'System32');let files=0,imports=0,localRuntimeImports=0;
 function visit(dir){for(const entry of readdirSync(dir,{withFileTypes:true})){if(entry.isSymbolicLink())continue;const path=join(dir,entry.name);if(entry.isDirectory()){visit(path);continue;}if(!/\.(exe|dll|node)$/i.test(entry.name))continue;
  files++;for(const name of peImports(readFileSync(path))){imports++;
   const local=existsSync(join(dirname(path),name))||existsSync(join(root,name));
   const runtime=/^(msvcp|vcruntime|vcomp|concrt)\d.*\.dll$/i.test(name);
   if(runtime){assert(local,`Missing app-local Microsoft runtime ${name} for ${relative(root,path)}`);localRuntimeImports++;}
   else assert(local||/^(api|ext)-ms-win-/i.test(name)||existsSync(join(system32,name)),`Missing ${name} for ${relative(root,path)}`);
  }
 }}
 visit(root);assert(files>0&&localRuntimeImports>0,'Expected native modules and app-local runtime imports');
 return{status:'PASS',files,mandatoryImports:imports,appLocalMicrosoftRuntimeImports:localRuntimeImports,compilerPathRequired:false};
}
