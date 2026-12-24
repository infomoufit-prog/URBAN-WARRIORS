// Display state from the club's explicit status and the scheduled start/end.
export function portalLocalDateTime(now=new Date()){
 const n=v=>String(v).padStart(2,'0');
 return `${now.getFullYear()}-${n(now.getMonth()+1)}-${n(now.getDate())} ${n(now.getHours())}:${n(now.getMinutes())}`;
}
export function portalSessionPhase(s,nowKey=portalLocalDateTime()){
 if(s.estado==='cancelada')return 'cancelada';
 if(s.estado==='completada')return 'finalizada';
 const date=String(s.fecha||''),start=String(s.hora_inicio||'').slice(0,5),end=String(s.hora_fin||'').slice(0,5);
 if(date<nowKey.slice(0,10)||end&&date+' '+end<=nowKey)return 'finalizada';
 if(s.estado==='en_curso'||start&&date+' '+start<=nowKey)return 'en_curso';
 return 'programada';
}
