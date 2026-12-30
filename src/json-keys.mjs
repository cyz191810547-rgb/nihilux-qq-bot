// JSON.parse retains only the last spelling of a repeated key. Run this
// after syntax validation, before authorizing a bill or accepting a reply.
// Walk the wire once, without recursive descent or a backtracking regexp
// over a potentially large completion. Only decode object keys.
export function uniqueKeys(text){
  const stack=[];
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='{')stack.push(new Set());
    else if(c==='}')stack.pop();
    else if(c==='"'){
      const start=i++;
      for(;i<text.length&&text[i]!=='"';i++)if(text[i]==='\\')i++;
      let j=i+1;
      while(j<text.length&&/\s/u.test(text[j]))j++;
      if(text[j]!==':')continue;
      const key=JSON.parse(text.slice(start,i+1)),obj=stack.at(-1);
      if(!obj||obj.has(key))return false;
      obj.add(key);
    }
  }
  return true;
}
