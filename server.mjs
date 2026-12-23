import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from './backend/http-server.mjs';
import {createVault} from './backend/vault.mjs';
import {ChatGPTAuth} from './backend/chatgpt-auth.mjs';
import {LectureLibrary} from './backend/library.mjs';
import {TranslationService} from './backend/chatgpt-translate.mjs';
import {chatProviderFromEnv} from './backend/chat-mock.mjs';
const project=fileURLToPath(new URL('.',import.meta.url)),root=path.join(project,'backend'),port=Number(process.env.DUVI_PORT||6103);
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('DUVI_PORT must be a port number between 1024 and 65535.');
// A separate encrypted vault and copied library ensure the active player is untouched.
const stateDirectory=path.join(process.env.LOCALAPPDATA||project,'StudyLibraryPreview');
const auth=new ChatGPTAuth({vault:createVault(stateDirectory)});await auth.init();
const library=new LectureLibrary({root});
const translations=new TranslationService({auth,library,root,cacheDirectory:path.join(root,'translations')});
// QA only: an explicit DUVI_CHAT_MOCK=1 swaps the chat's ChatGPT connection for a local mock stream; DUVI_UPSTREAM_URL
// sends the same requests to a local stub (loopback IP literal) to inspect what is sent. DUVI_CHAT_MOCK wins.
const {provider:chatProvider,warning}=chatProviderFromEnv(process.env);
if(warning)console.warn(warning);
// Opt-in: check-question code runs only with DUVI_QUIZ_CODE_EXECUTION=1 (docs/LEARNING_DESIGN.md, 실행 경계).
const codeExecution=process.env.DUVI_QUIZ_CODE_EXECUTION==='1';
const server=createServer({auth,translations,library,root,staticRoot:path.join(project,'dist/client'),port,chatProvider,codeExecution,stateDirectory});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{
  await server.stopLocalASR();
  server.close();
});
server.on('error',error=>{console.error(error.code==='EADDRINUSE'?`${port} 포트가 사용 중입니다.`:'미리보기 서버를 시작할 수 없습니다.');process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log(`Study library: http://127.0.0.1:${port}`));
