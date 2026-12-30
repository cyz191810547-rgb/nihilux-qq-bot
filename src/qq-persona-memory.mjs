// Six read models with different authority. Life and knowledge belong to the
// character. The other four views only contain scoped, receipted observations.
import {canonFor,characterAt,LIVE_PHASE} from './nihilux-core.mjs';
import {selfBefore} from './qq-self.mjs';

export function priorToMessage(history,now,phase=LIVE_PHASE) {
  const core=characterAt(phase);
  const past=selfBefore(history,now);
  return {core,past};
}

// Restrict every dynamic view to the evidence that actually fits this turn.
// Selecting a user's statement never grants it the authority of a witnessed fact.
export function recallFor(person,evidence,line) {
  const {core,past}=person;
  const {life,semantic,values}=canonFor(core,line);
  const included={user:new Map(),self:new Map()};
  for(const record of evidence)included[record.speaker].set(record.sourceId,new Set(record.aspects));
  const own=e=>included.self.has(e.sourceId)&&(!e.kind||included.self.get(e.sourceId).has(e.kind));
  const theirs=e=>included.user.has(e.sourceId)&&(!e.kind||included.user.get(e.sourceId).has(e.kind));
  const memory={
    life,semantic,
    episodes:past.episodes.filter(e=>own(e)||theirs(e)).map(e=>({
      sourceId:e.sourceId,deliveredAt:e.deliveredAt,own:own(e),theirs:theirs(e),
      ...(included.user.has(e.expectation)?{expectation:e.expectation}:{}),
      ...(included.self.has(e.respondsTo)?{respondsTo:e.respondsTo}:{})
    })),
    emotional:past.feelings.filter(own).map(({sourceId,kind,until,expectation})=>({sourceId,kind,until,
      ...(included.user.has(expectation)?{expectation}:{})})),
    relational:past.relationships.filter(own),
    intentions:past.goals.filter(own)
  };
  return {memory,values,claims:past.claims.filter(theirs),open:past.open.filter(own).map(e=>e.sourceId)};
}
