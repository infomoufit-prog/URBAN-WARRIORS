// R337: presentation-only finance amounts; attendance uses the club's local wall clock.
const amount=value=>Number.isFinite(Number(value))?Number(value):0;
export function chargeDisplayAmounts(row={}){
  return {amount:amount(row.importe),collected:amount(row.pagado_validado),pending:amount(row.saldo)};
}
const SESSION_LABELS={pendiente:'Pendiente',presente:'Presente',ausente:'Ausente',ausencia_justificada:'Ausencia justificada',retraso:'Retraso'};
export const attendanceStateLabel=value=>SESSION_LABELS[value]||String(value||'').replaceAll('_',' ');
export function localAttendanceClock(now=new Date(),zone='Europe/Madrid'){
  try{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute+':'+p.second;}catch{return '';}
}
export function attendanceStartKey(session){
  const day=String(session?.fecha||'').slice(0,10),time=String(session?.hora_inicio||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/.test(time))return '';
  return day+' '+(time.length===5?time+':00':time.slice(0,8));
}
const cancelled=s=>['cancelada','cancelado'].includes(s?.estado);
export function canRecordAttendance(session,status,now=new Date(),zone='Europe/Madrid'){
  const start=attendanceStartKey(session),clock=localAttendanceClock(now,zone);
  if(!start||!clock||cancelled(session)||!['presente','ausente','retraso','ausencia_justificada'].includes(status))return false;
  return status==='ausencia_justificada'||start<=clock;
}
// The deployed check-in RPC checks CURRENT_DATE (UTC), unlike historical
// attendance. Do not send access records for prior days, or before class starts.
export function canRecordClassCheckin(session,now=new Date(),zone='Europe/Madrid'){
  return canRecordAttendance(session,'presente',now,zone)&&String(session.fecha).slice(0,10)===localAttendanceClock(now,'UTC').slice(0,10);
}
export function selectAttendanceSessions(rows=[],preferred='',now=new Date(),zone='Europe/Madrid'){
  const clock=localAttendanceClock(now,zone);
  const dated=rows.filter(s=>s?.id&&attendanceStartKey(s)).slice().sort((a,b)=>attendanceStartKey(a).localeCompare(attendanceStartKey(b))||String(a.id).localeCompare(String(b.id)));
  const upcoming=dated.filter(s=>!cancelled(s)&&attendanceStartKey(s)>=clock);
  const past=dated.filter(s=>attendanceStartKey(s)<clock).reverse();
  const running=past.find(s=>!cancelled(s)&&s.estado==='en_curso');
  const chosen=dated.find(s=>s.id===preferred)||running||upcoming[0]||past.find(s=>!cancelled(s))||dated[0]||null;
  const options=[...upcoming.slice(0,60),...past.slice(0,60)];
  if(chosen&&!options.some(s=>s.id===chosen.id))options.unshift(chosen);
  return {options,selected:chosen?.id||''};
}

// Presentation only. Elapsed scheduled time never certifies that a class took place.
export function calendarSessionStatus(row,clock=localAttendanceClock()){
 const start=attendanceStartKey(row),day=start.slice(0,10),end=attendanceStartKey({...row,hora_inicio:row?.hora_fin});
 if(!['programada','en_curso'].includes(row?.estado)||!start||!clock)return row?.estado||'';
 if(day<clock.slice(0,10)||end&&end<=clock)return 'elapsed';
 return row.estado;
}
export function upcomingCalendarSessions(rows=[],clock=localAttendanceClock()){
 return rows.filter(r=>r.estado==='programada'&&attendanceStartKey(r)&&attendanceStartKey(r)>=clock).sort((a,b)=>attendanceStartKey(a).localeCompare(attendanceStartKey(b))||String(a.id).localeCompare(String(b.id)));
}
