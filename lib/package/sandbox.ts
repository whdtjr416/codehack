import sqlSource from "sql.js/dist/sql-wasm.js?raw";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { cleanCodingHtml } from "../coding/preview";
import { createVaultEngine, checkVault } from "./runtime";
import type { PackageFiles } from "../content/package/course";

const json = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");
let wasm: Promise<ArrayBuffer> | undefined;
export function loadPackageWasm() {
  if (!wasm)
    wasm = fetch(wasmUrl)
      .then((response) => {
        if (!response.ok) throw Error("SQLite 실행기 로딩 실패");
        return response.arrayBuffer();
      })
      .catch((error) => {
        wasm = undefined;
        throw error;
      });
  return wasm;
}
export const packageWorkerSource = `${sqlSource}\nconst createVaultEngine = ${createVaultEngine.toString()};\nconst checkVault = ${checkVault.toString()};
let engine, SQL, files;
let cryptoId=0;const cryptoPending=new Map();
const derivePassword=(password,salt)=>new Promise((resolve,reject)=>{const key=++cryptoId;cryptoPending.set(key,{resolve,reject});postMessage({type:'derive',key,password,salt:Array.from(salt)});});
let queue = Promise.resolve();
self.onmessage = (event) => {
  const message = event.data;
  if(message.type==='derived'){const item=cryptoPending.get(message.key);if(item){cryptoPending.delete(message.key);message.error?item.reject(Error(message.error)):item.resolve(message.result);}return;}
  queue = queue.then(async () => {
    try {
      if (message.type === 'init') {
        SQL = await initSqlJs({ wasmBinary: message.wasm });
        files = message.files;
        engine = await createVaultEngine(SQL, files, derivePassword);
        postMessage({ id: message.id, result: { ready: true, warning: engine.seedError } });
      } else if (message.type === 'request') {
        if (!engine) throw Error('실행 버튼으로 프로젝트를 먼저 실행하세요.');
        const response = await engine.request(message.request);
        postMessage({ id: message.id, result: response });
      } else if (message.type === 'grade') {
        if (!SQL) throw Error('SQLite가 준비되지 않았습니다.');
        const fresh = await createVaultEngine(SQL, files, derivePassword);
        try { postMessage({ id: message.id, result: { checks: await checkVault(fresh, message.stage) } }); }
        finally { fresh.close(); }
      }
    } catch (error) { postMessage({ id: message.id, error: error.message || String(error) }); }
  });
};`;

export function packageHostDocument(token: string) {
  if (!/^[a-zA-Z0-9-]+$/.test(token)) throw Error("Invalid sandbox token");
  const policy = `default-src 'none'; script-src 'nonce-${token}' 'unsafe-eval'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`;
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${policy}"></head><body><script nonce="${token}">
(() => {
  let worker;
  const send = (data) => parent.postMessage({ channel: 'codehack-package-engine', token: ${json(token)}, ...data }, '*');
  addEventListener('message', (event) => {
    if(event.source !== parent || event.data?.token !== ${json(token)}) return;
    const message = event.data;
    if(message.type === 'stop') { worker?.terminate(); worker = undefined; return; }
    if(message.type === 'init') {
      worker?.terminate();
      const url = URL.createObjectURL(new Blob([message.script], {type: 'text/javascript'}));
      worker = new Worker(url); URL.revokeObjectURL(url);
      worker.onmessage = (event) => send(event.data);
      worker.onerror = (event) => { event.preventDefault(); send({id:message.id,error:'실행기 오류: '+event.message}); };
    }
    worker?.postMessage(message);
  });
  send({type:'host-ready'});
  addEventListener('pagehide', () => worker?.terminate());
})();</script></body></html>`;
}

export function packagePreviewDocument(files: PackageFiles, token: string) {
  const policy = `default-src 'none'; script-src 'nonce-${token}'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${policy}"><style>${files.css.replace(/</g, "\\3c ")}</style></head><body>${cleanCodingHtml(files.html)}<script nonce="${token}">
(() => {
  let seq=0; const pending=new Map();
  const send=(data)=>parent.postMessage({channel:'codehack-package-preview',token:${json(token)},...data},'*');
  const status=(text)=>{const el=document.getElementById('status');if(el)el.textContent=text;};
  const api=(method,path,body)=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});send({type:'request',id,request:{method,path,body}});});
  addEventListener('message',(event)=>{
    if(event.source!==parent||event.data?.token!==${json(token)})return;
    const {id,response,error}=event.data;const item=pending.get(id);if(!item)return;pending.delete(id);
    error?item.reject(Error(error)):item.resolve(response);
  });
  const load=async()=>{
    const result=await api('GET','/api/documents');const list=document.getElementById('documents');
    if(!list)return;list.replaceChildren();
    if(result.status!==200||!Array.isArray(result.body)){status(JSON.stringify(result.body));return;}
    for(const doc of result.body){const li=document.createElement('li');const button=document.createElement('button');button.textContent=String(doc.title);button.type='button';button.onclick=async()=>{try{const r=await api('GET','/api/documents/'+doc.id);status(r.status===200?String(r.body.content):JSON.stringify(r.body));}catch(error){status(error.message);}};li.append(button);list.append(li);}
  };
  document.addEventListener('submit',async(event)=>{
    event.preventDefault();const form=event.target;const data=Object.fromEntries(new FormData(form));
    try {
      if(form.id==='login-form'){const result=await api('POST','/api/login',data);status(result.status===200?'로그인됨: '+result.body.username:JSON.stringify(result.body));if(result.status===200)await load();}
      if(form.id==='document-form'){const result=await api('POST','/api/documents',data);status(result.status===201?'문서를 저장했습니다.':JSON.stringify(result.body));if(result.status===201){form.reset();await load();}}
    }catch(error){status(error.message);}
  },true);
  document.addEventListener('click',async(event)=>{
    if(event.target.closest?.('a'))event.preventDefault();
    try{if(event.target.closest?.('#refresh'))await load();if(event.target.closest?.('#logout')){await api('POST','/api/logout');status('로그아웃됨');document.getElementById('documents')?.replaceChildren();}}catch(error){status(error.message);}
  });
  const has=(selector)=>!!document.querySelector(selector);
  const checks=[
    {label:'로그인 폼',passed:has('#login-form input[name="username"]')&&has('#login-form input[name="password"][type="password"]')&&has('#login-form button[type="submit"]'),detail:'login-form / username / password / 제출 버튼'},
    {label:'문서 작성 폼',passed:has('#document-form [name="title"]')&&has('#document-form [name="content"]')&&has('#document-form button[type="submit"]'),detail:'document-form / title / content / 제출 버튼'},
    {label:'목록·상태 영역',passed:has('#documents')&&has('#status'),detail:'documents / status'},
  ];
  send({type:'ui-checks',checks});
})();</script></body></html>`;
}
