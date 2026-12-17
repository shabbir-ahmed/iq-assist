import type {GuidedSuggestion} from "./guided-interview";
import type {PracticeFact} from "./practice";
/** Transparent line suggestions, not semantic resume analysis. Original spans stay exact. */
export function proposeGuidedFacts(value:string):GuidedSuggestion[]{
 if(typeof value!=="string"||value.length>30000)throw Error("Use at most 30,000 characters.");
 const source=value,result:GuidedSuggestion[]=[];let start=0,inProjects=false;
 for(const raw of source.split(/\n/)){
  const line=raw.trim(),at=start+raw.indexOf(line);start+=raw.length+1;
  if(!line)continue;
  if(/^(?:projects?|selected projects?)\s*:?$/i.test(line)){inProjects=true;continue;}
  if(/^(?:skills?|education|experience|employment|summary|certifications?)\s*:?$/i.test(line)){inProjects=false;continue;}
  if(line.length>500||/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|https?:\/\/|www\./i.test(line)||/^(?:name|email|phone|address|contact|linkedin|github)\s*:/i.test(line)||/^[+()\d\s.-]{8,}$/.test(line))continue;
  let type:PracticeFact["kind"]|undefined;
  if(/\b(?:software engineer|(?:front.?end|back.?end|full.?stack|web|mobile) developer|engineering intern)\b/i.test(line))type="role";
  else if(/\b(?:JavaScript|TypeScript|React|Svelte|Python|Java|Go|Rust|SQL|Node\.js|Elixir)\b/i.test(line)&&!inProjects&&!/\b(?:built|developed|implemented|project)\b/i.test(line))type="skill";
  else if(inProjects||/\b(?:projects?|built|developed|implemented|designed|created|contributed)\b/i.test(line))type="project";
  if(type)result.push({id:`source-${at}-${at+line.length}`,kind:type,text:line,start:at,end:at+line.length,quote:line});
  if(result.length===20)break;
 }
 return result;
}
