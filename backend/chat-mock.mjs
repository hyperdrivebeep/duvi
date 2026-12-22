// Test-only stand-in for the ChatGPT account and Responses stream, used by the side chat when
// server.mjs runs with DUVI_CHAT_MOCK=1. It never runs by default and never contacts OpenAI.
// Its answers only echo the context the server assembled; they say nothing about real answer quality.
import {QUIZ_MARKER,WARRANT_OPTIONS} from './learning-quiz.mjs';
export const MOCK_MODEL={id:'duvi-mock-tutor',name:'모의 튜터 · QA 전용 (실제 ChatGPT 아님)'};
/**
 * Deterministic check questions from the payload, in the duvi-quiz-v2 shape: verbatim quotes (verifiable), a coded
 * prediction, a warrant question whose variant reaches another verdict, an unchecked quote, review variants, per-option
 * reasons and thinking questions, plus one question the checks drop (only its key is long).
 */
export function mockQuiz(payload){
  const rows=payload.transcript,first=rows.find(row=>row.en.length>=20)||rows[0],last=rows.at(-1),tag='[모의 문제 · 실제 ChatGPT 아님]';
  const quoted=(row,extra)=>({source:{kind:'transcript',ref:row.at},quote:row.en,concepts:[],...extra});
  const verdicts=['결론의 모든 부분을 주어진 근거가 뒷받침한다.','주어진 사실 하나가 결론과 맞지 않는다.','결론의 일부는 근거가 뒷받침하지도 반박하지도 않는다.'];
  const items=[
    {type:'apply',prompt:`${tag} 아래 코드는 무엇을 출력할까요? 먼저 예측하세요.`,think:'실행 전에 예상값을 적었나요?',code:'print(7 / 2)\nprint(7 // 2)',options:['3.5\n3.5','3.5\n3','3\n3'],
      reasons:['//도 /처럼 나눈다고 본 착각입니다.','/는 실수 나눗셈, //는 몫만 남깁니다.','/도 정수만 낸다고 본 착각입니다.'],answer:'3.5\n3',source:{kind:'transcript',ref:first.at},quote:'',concepts:[],
      variant:{prompt:`${tag} 숫자를 바꿨습니다. 아래 코드는 무엇을 출력할까요?`,think:'두 연산자의 차이를 한 줄로 말해 보세요.',code:'print(9 / 4)\nprint(9 // 4)',options:['2.25\n2.25','2.25\n2','2\n2'],
        reasons:['//도 /처럼 나눈다고 본 착각입니다.','/는 실수 나눗셈, //는 몫만 남깁니다.','/도 정수만 낸다고 본 착각입니다.'],answer:'2.25\n2',source:{kind:'transcript',ref:first.at},quote:'',concepts:[]}},
    {type:'recall',prompt:`${tag} [${first.at}]에서 강의가 한 말을 내 말로 적어 보세요.`,think:'그 말이 왜 필요했는지도 떠올려 보세요.',answer:first.ko||first.en,...quoted(first,{concepts:payload.concepts.slice(0,1)}),
      variant:{prompt:`${tag} [${first.at}]의 요점을 다른 예를 들어 설명해 보세요.`,answer:first.ko||first.en,...quoted(first)}},
    {type:'discriminate',prompt:`${tag} [${last.at}] 문장이 말하는 것과 다른 설명을 가르려면 무엇을 보면 될까요?`,think:'두 설명이 맞다면 각각 무엇이 보여야 하나요?',answer:'두 설명의 예측이 달라지는 입력을 하나 골라 결과를 본다.',...quoted(last)},
    {type:'warrant',prompt:`${tag} 7 / 2를 실행해 3.5가 나왔습니다. "7 / 2의 결과는 3.5이고 7 // 2보다 빨리 계산된다"는 결론과 주어진 근거는 어떤 관계인가요?`,think:'내 결론이 틀렸다면 데이터가 어떻게 보였을까?',options:[...WARRANT_OPTIONS],reasons:verdicts,answer:WARRANT_OPTIONS[2],
      source:{kind:'transcript',ref:first.at},quote:'This sentence is not in the transcript at all.',concepts:[],
      variant:{prompt:`${tag} 7 / 2, 9 / 4, 1 / 8을 실행해 3.5, 2.25, 0.125가 나왔습니다. "/는 언제나 정수를 낸다"는 결론과 주어진 근거는 어떤 관계인가요?`,options:[...WARRANT_OPTIONS],reasons:verdicts,answer:WARRANT_OPTIONS[1],source:{kind:'transcript',ref:first.at},quote:'',concepts:[]}},
    {type:'find_error',prompt:`${tag} 다음 중 [${first.at}] 근처 설명을 잘못 옮긴 문장은?`,think:'각 문장이 맞다면 강의에서 무엇이 들렸어야 하나요?',options:['컴퓨터는 계산한 결과를 기억한다','컴퓨터는 스스로 무엇을 할지 정한다','컴퓨터는 명령을 순서대로 따른다'],
      reasons:['강의가 말한 대로입니다.','컴퓨터는 받은 명령만 합니다. 이 문장이 잘못 옮긴 것입니다.','강의가 말한 대로입니다.'],answer:'컴퓨터는 스스로 무엇을 할지 정한다',source:{kind:'transcript',ref:first.at},quote:'',concepts:[]},
    // Dropped by the longest-key check: the key alone is much longer than the other options.
    {type:'apply',prompt:`${tag} 값을 저장하라는 명령 다음에는 무슨 일이 일어날까요?`,options:['값이 메모리의 정해진 자리에 들어가 나중에 다시 쓸 수 있다','없어진다','화면'],reasons:['맞습니다.','틀립니다.','틀립니다.'],
      answer:'값이 메모리의 정해진 자리에 들어가 나중에 다시 쓸 수 있다',source:{kind:'transcript',ref:first.at},quote:'',concepts:[]},
  ];
  // "#검사탈락" in the concepts keeps only the question the checks drop, to exercise the all-dropped screen.
  if(payload.concepts.includes('#검사탈락'))return JSON.stringify({items:items.slice(-1)});
  const excerpt=payload.excerpts[0],line=excerpt?.text.split('\n').find(row=>row.trim().length>=8);
  if(excerpt&&line)items.push({type:'recall',prompt:`${tag} ${excerpt.ref}의 이 줄이 하는 일을 설명하세요.`,answer:'(모의) 저장소 줄의 역할',source:{kind:excerpt.kind,ref:excerpt.ref,repo:excerpt.repo},quote:line.trim(),concepts:[]});
  return JSON.stringify({items});
}
const encoder=new TextEncoder();
const frame=event=>encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
export function mockAnswer(body){
  const [contextMessage,...turns]=body.input,question=turns.at(-1)?.content||'';
  const context=JSON.parse(contextMessage.content.slice(contextMessage.content.indexOf('\n')+1));
  const current=context.transcript.find(row=>row.current)||context.transcript[0];
  const earlier=turns.length-1;
  return `[모의 답변 · 실제 ChatGPT 아님]\n비유로 먼저: 지금 장면은 요리 레시피를 한 단계씩 따라 하는 것과 비슷해요. 각 단계가 다음 단계의 재료가 됩니다.\n\n질문 "${question.slice(0,80)}"에 대해, 지금 보던 [${context.playback}] 근처${current?`의 "${current.en.slice(0,90)}"`:''} 장면을 보면 됩니다.\n받은 문맥: 강의 "${context.lecture.title.slice(0,60)}", 대본 ${context.transcript.length}문장, 내 기록 ${context.learnerNotes.length}개, 이전 대화 ${earlier}개.\n\n예측해 보기: 이 단계를 하나 빼면 결과가 어떻게 달라질지 먼저 적어 보세요.`;
}
export function createMockChatProvider({delayMs=45,chunk=4}={}){
  const auth={state:{activeId:'duvi-mock'},models:async()=>[MOCK_MODEL],token:async()=>'mock-token'};
  async function fetcher(url,init){
    const body=JSON.parse(init.body),signal=init.signal;
    const context=body.input[0]?.content||'';
    // "#실패" in the concepts exercises the generation failure path.
    if(context.startsWith(QUIZ_MARKER)){
      const payload=JSON.parse(context.slice(QUIZ_MARKER.length+1));
      if(payload.concepts.includes('#실패'))return new Response(frame({type:'response.failed',response:{error:{code:'subscription_sharing_usage_limit_exceeded'}}}),{headers:{'Content-Type':'text/event-stream'}});
      const text=mockQuiz(payload);
      return new Response(frame({type:'response.completed',response:{status:'completed',output:[{content:[{type:'output_text',text}]}]}}),{headers:{'Content-Type':'text/event-stream'}});
    }
    const question=body.input.at(-1).content;
    // "#한도" exercises the usage-limit error path in the browser.
    if(question.includes('#한도'))return new Response(frame({type:'response.failed',response:{error:{code:'subscription_sharing_usage_limit_exceeded'}}}),{headers:{'Content-Type':'text/event-stream'}});
    const text=mockAnswer(body);
    const stream=new ReadableStream({async start(controller){
      try{
        for(let i=0;i<text.length;i+=chunk){
          if(signal?.aborted)throw signal.reason;
          controller.enqueue(frame({type:'response.output_text.delta',delta:text.slice(i,i+chunk)}));
          await new Promise(resolve=>setTimeout(resolve,delayMs));
        }
        controller.enqueue(frame({type:'response.completed',response:{status:'completed',output:[{content:[{type:'output_text',text}]}]}}));controller.close();
      }catch(error){controller.error(error);}
    }});
    return new Response(stream,{headers:{'Content-Type':'text/event-stream'}});
  }
  return {auth,fetcher};
}

/**
 * Test-only: DUVI_UPSTREAM_URL=http://127.0.0.1:<port>/ sends the chat's and quiz's real Responses requests (the bodies
 * the server builds) to a local stub instead of api.openai.com, with a stand-in token. Off by default; loopback only;
 * chat and quiz never use the learner's account (translation and the tutor keep the real connection).
 * QA uses it to compare what the UI says is sent with what is sent.
 * Only the IP literals 127.0.0.1 and [::1] count as loopback: `localhost` goes through the hosts file and the resolver,
 * so it can name a non-loopback address, and the learner's request bodies would then leave the machine.
 */
export function createUpstreamStubProvider(base){
  const url=new URL(base);
  if(url.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(url.hostname))throw new Error('DUVI_UPSTREAM_URL must be a loopback http URL with an IP literal (127.0.0.1 or [::1]).');
  const auth={state:{activeId:'duvi-upstream-stub'},models:async()=>[{id:'duvi-upstream-stub',name:'QA 스텁 · 실제 ChatGPT 아님'}],token:async()=>'stub-token'};
  // redirect:'error': a 307/308 from the stub port must not resend the learner's request body outside the loopback.
  return {auth,fetcher:(target,init)=>fetch(new URL('responses',url),{...init,headers:{...init.headers,'X-Duvi-Target':String(target)},redirect:'error'})};
}

/** The server's QA switches: DUVI_CHAT_MOCK=1 wins over DUVI_UPSTREAM_URL; with neither, the real connection (provider undefined). */
export function chatProviderFromEnv(env){
  if(env.DUVI_CHAT_MOCK==='1')return {provider:createMockChatProvider(),warning:'DUVI_CHAT_MOCK=1: 질문하기 채팅이 테스트용 모의 답변을 씁니다. 실제 ChatGPT가 아닙니다.'};
  if(env.DUVI_UPSTREAM_URL)return {provider:createUpstreamStubProvider(env.DUVI_UPSTREAM_URL),warning:`DUVI_UPSTREAM_URL: 질문과 확인 문제 요청을 ${env.DUVI_UPSTREAM_URL} 스텁으로 보냅니다(QA 전용). 실제 ChatGPT가 아닙니다.`};
  return {provider:undefined,warning:null};
}
