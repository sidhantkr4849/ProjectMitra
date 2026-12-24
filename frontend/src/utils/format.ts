export function money(value:number){return new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(value||0)}
export function shortMoney(value:number){return value>=10000000?'₹'+(value/10000000).toFixed(1)+' Cr':money(value)}
export function dateFmt(value?:string){return value?new Date(value).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}):'—'}
export function statusLabel(status:string){return status.replaceAll('_',' ').toLowerCase().replace(/\b\w/g,x=>x.toUpperCase())}
