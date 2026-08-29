// Pure logic used by Nothing. Extracted so the number/title math is testable.
export function ordinal(n){
  const s=['th','st','nd','rd'], v=n%100;
  return n.toLocaleString('en-US')+(s[(v-20)%10]||s[v]||s[0]);
}
export function realFromRaw(raw, baseline){
  return Math.max(0, (Number(raw)||0) - baseline);
}
// Title tiers for the local click count (must match index.html titleFor()).
export function titleFor(n){
  return n>=5000?'Legend of the Void':n>=1000?'Nothing Incarnate':n>=500?'Devout Clicker':
         n>=200?'Committed':n>=50?'Repeat Offender':n>=10?'Curious':n>=1?'Initiate':'';
}
