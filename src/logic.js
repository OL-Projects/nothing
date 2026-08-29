// Pure logic used by Nothing. Extracted so the rank/ordinal math is testable.
export function ordinal(n){
  const s=['th','st','nd','rd'], v=n%100;
  return n.toLocaleString('en-US')+(s[(v-20)%10]||s[v]||s[0]);
}
export function realFromRaw(raw, baseline){
  return Math.max(0, (Number(raw)||0) - baseline);
}
export function badgeFor(mine){
  return mine>=100?'Centurion of Nothing':mine>=50?'Devout':mine>=25?'Committed':
         mine>=10?'Curious++':mine>=3?'Repeat Offender':'Initiate';
}
