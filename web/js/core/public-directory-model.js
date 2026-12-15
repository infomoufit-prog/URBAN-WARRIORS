export const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export const foldIncludes = (value, query) => normalize(value).includes(normalize(query));
export const LBS_PER_KG = 2.20462262185;
export const weight = (kg, locale='es') => {
 if (kg == null || kg === '' || !Number.isFinite(Number(kg))) return '';
 const f=new Intl.NumberFormat(locale,{maximumFractionDigits:2}), pounds=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
 return f.format(Number(kg))+' kg / '+pounds.format(Number(kg)*LBS_PER_KG)+' lb';
};
export function categoryMatch(c, f) {
 if (f.discipline && normalize(c.discipline)!==normalize(f.discipline)) return false;
 if (f.mode && c.mode!==f.mode) return false;
 if ((f.min || f.max) && (c.category_kg==null || !Number.isFinite(Number(c.category_kg)))) return false;
 return (!f.min || Number(c.category_kg)>=Number(f.min)) && (!f.max || Number(c.category_kg)<=Number(f.max));
}
export function localSearch(rows, f) {
 return rows.filter(r=>r.explicit_public===true && r.adult===true
 && (!f.q||[r.public_name,...(r.aliases||[])].some(n=>foldIncludes(n,f.q)))
 && (!f.country||r.training_country===f.country)
 && (!f.region||foldIncludes(r.training_region,f.region)) && (!f.club||foldIncludes(r.public_club,f.club))
 && (!f.issuer||foldIncludes(r.issuer,f.issuer))
 && (!f.available||r.matching_available===true)
 && (!f.destination||(r.matching_available===true&&(r.matching_regions||[]).includes(f.destination)))
 && (!(f.discipline||f.mode||f.min||f.max)||(r.categories||[]).some(c=>categoryMatch(c,f))));
}
export const publicNames = Object.freeze({es:'Directorio deportivo',en:'Fight directory'});
