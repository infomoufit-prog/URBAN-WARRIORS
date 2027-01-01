import {localAttendanceClock} from './tester-fixes-r337.js';
// Display state from the club's explicit status and the scheduled start/end.
export function portalLocalDateTime(now=new Date()){
 return localAttendanceClock(now).slice(0,16);
}
export function portalSessionPhase(s,nowKey=portalLocalDateTime()){
 if(s.estado==='cancelada')return 'cancelada';
 if(s.estado==='completada')return 'finalizada';
 const date=String(s.fecha||''),start=String(s.hora_inicio||'').slice(0,5),end=String(s.hora_fin||'').slice(0,5);
 if(date<nowKey.slice(0,10)||end&&date+' '+end<=nowKey)return 'finalizada';
 if(s.estado==='en_curso'||start&&date+' '+start<=nowKey)return 'en_curso';
 return 'programada';
}
