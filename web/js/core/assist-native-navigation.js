// Only opens already-rendered, permission-filtered native controls; never writes.
export async function openAssistNativeEntries({route,entry,nextEntry,safe,root=document,timeoutMs=5000}){
    if(!safe())return false;
    // The finance register is a disclosure, not a visible action until opened.
    // Tab transitions also fetch and render asynchronously. Never report a
    // successful handoff for a missing/hidden/disabled native control.
    for(const id of [entry,nextEntry].filter(Boolean)){
      if(!safe())return false;
      if(route==='finance'&&['new-charge','finance-register-oneoff'].includes(id)){
        const register=root.getElementById('finance-register');
        const summary=register?.querySelector(':scope > summary');
        if(register&&!register.open){if(!summary?.getClientRects().length)return false;summary.click();}
      }
      const until=Date.now()+timeoutMs;let b;
      do{
        if(!safe())return false;
        b=root.getElementById(id);
        if(route==='finance'&&['fv2-tab-reports','fv2-tab-automations'].includes(id)){
          const disclosure=b?.closest('details.fv2-more-tools');
          if(disclosure&&!disclosure.open){
            const summary=disclosure.querySelector(':scope > summary');
            if(!summary?.getClientRects().length)return false;
            summary.click();
          }
        }
        if(b&&!b.disabled&&b.getClientRects().length)break;
        await new Promise(resolve=>setTimeout(resolve,50));
      }while(Date.now()<until);
      if(!safe()||!b||b.disabled||!b.getClientRects().length)return false;
      const expected=({ 'new-charge':'#modal-layer #wiz', 'finance-register-oneoff':'#modal-layer .kx-collection-form', 'report-new':'#modal-layer #modal-form [name="tipo"]', 'new-rule':'#modal-layer #modal-form [name="periodicidad"]' })[id];
      const previous=expected?root.querySelector(expected):null;
      b.click();
      await new Promise(resolve=>requestAnimationFrame(resolve));
      if(expected){
        const deadline=Date.now()+timeoutMs;
        do{
          if(!safe())return false;
          const control=root.querySelector(expected);
          if(control&&control!==previous&&control.getClientRects().length)break;
          if(Date.now()>=deadline)return false;
          await new Promise(resolve=>setTimeout(resolve,50));
        }while(true);
      }
    }
    return safe();
}
