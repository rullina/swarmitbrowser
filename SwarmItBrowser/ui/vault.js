"use strict";
const vaultTextEnglish = globalThis.document?.documentElement?.lang === 'en';
const vaultText = (english, original) => vaultTextEnglish ? english : original;
let credsProfile = null, editingCredId = null, totpTimer = null;
// Credentials Vault Modal
function credMsg(txt, err = false) {
  const b = el('credMsg');
  b.className = err ? 'warning' : 'notice hint';
  b.textContent = txt;
  b.hidden = false;
}
function resetCredForm() {
  editingCredId = null;
  el('credForm').reset();
  el('credFormTitle').textContent = vaultText('Add sign-in', 'Добавить вход');
  el('credPassword').placeholder = '••••••••';
  el('credTotp').placeholder = vaultText('JBSWY3DPEHPK3PXP or otpauth://…', 'JBSWY3DPEHPK3PXP или otpauth://…');
  el('credCancelEdit').hidden = true;
}
async function openCreds(p) {
  el('credsList').replaceChildren();
  credsProfile = {...p};
  const active = credsProfile;
  el('credsWhose').textContent = `${p.name}`;
  el('credMsg').hidden = true;
  resetCredForm();
  el('credsDialog').showModal();
  await loadCreds();
  if (credsProfile!==active || !el('credsDialog').open) return;
  clearInterval(totpTimer);
  totpTimer = setInterval(() => {
    if (!el('credsDialog').open || active!==credsProfile || document.hidden) return;
    document.querySelectorAll('[data-totp-id]').forEach(async span => {
      try {
        const t = await request('cred_totp', { id: credsProfile.id, cred_id: Number(span.dataset.totpId) });
        if (active!==credsProfile || !span.isConnected) return;
        span.textContent = (vaultTextEnglish ? `2FA ${t.code} · ${t.remaining}s` : `2FA ${t.code} · ${t.remaining}с`);
      } catch (_) {}
    });
  }, 1500);
}
async function loadCreds() {
  if (!credsProfile) return;
  try {
    const current = credsProfile;
    const res = await request('cred_list', { id: current.id });
    if (current!==credsProfile || !el('credsDialog').open) return;
    renderCredsList(res.credentials || []);
  } catch (err) {
    credMsg(err.message, true);
  }
}
function renderCredsList(list) {
  const root = el('credsList');
  root.replaceChildren();
  if (!list.length) {
    root.append(make('p', 'hint', vaultText('No saved logins for this profile yet.', 'Пока нет сохранённых логинов для этого профиля.')));
    return;
  }
  for (const c of list) {
    const owner = credsProfile;
    const row = make('div', 'cred-row');
    const info = make('div', 'cred-info');
    info.append(make('b', '', c.site));
    info.append(make('span', '', c.login + (c.note ? ' · ' + c.note : '')));
    if (c.has_totp) {
      const tb = make('span', 'totp-badge', '2FA …');
      tb.dataset.totpId = String(c.id);
      request('cred_totp', { id: credsProfile.id, cred_id: c.id }).then(t => {
        tb.textContent = (vaultTextEnglish ? `2FA ${t.code} · ${t.remaining}s` : `2FA ${t.code} · ${t.remaining}с`);
      }).catch(() => {});
      info.append(tb);
    }
    const acts = make('div', 'cred-actions');

    const cLogin = make('button', '', vaultText('Username', 'Логин'));
    cLogin.onclick = async () => {
      try { await navigator.clipboard.writeText(c.login); credMsg(vaultText('Username copied', 'Логин скопирован')); }
      catch { credMsg(vaultText('Clipboard unavailable.', 'Буфер обмена недоступен.'),true); }
    };
    const cPass = make('button', '', vaultText('Password', 'Пароль'));
    cPass.onclick = async () => {
      try {
        const s = await request('cred_reveal', { id: owner.id, cred_id: c.id });
        if (owner!==credsProfile || !el('credsDialog').open) return;
        await navigator.clipboard.writeText(s.password);
        credMsg(vaultText('Password copied for ', 'Пароль скопирован для ') + c.site);
      } catch (e) { credMsg(e.message, true); }
    };
    acts.append(cLogin, cPass);
    if (c.has_totp) {
      const cTotp = make('button', '', '2FA');
      cTotp.onclick = async () => {
        try {
          const t = await request('cred_totp', { id: owner.id, cred_id: c.id });
          if (owner!==credsProfile || !el('credsDialog').open) return;
          await navigator.clipboard.writeText(t.code);
          credMsg((vaultTextEnglish ? `2FA copied · ${t.remaining} s` : `2FA скопирован · ${t.remaining} с`));
        } catch (e) { credMsg(e.message, true); }
      };
      acts.append(cTotp);
    }
    const editBtn = make('button', '', vaultText('Edit', 'Изм.'));
    editBtn.onclick = () => {
      editingCredId = c.id;
      el('credFormTitle').textContent = vaultText('Edit sign-in', 'Редактировать вход');
      el('credSite').value = c.site;
      el('credLogin').value = c.login;
      el('credNote').value = c.note || '';
      el('credPassword').value = '';
      el('credPassword').placeholder = vaultText('Leave blank to keep unchanged', 'Оставьте пустым, чтобы не менять');
      el('credTotp').value = '';
      el('credTotp').placeholder = c.has_totp ? vaultText('2FA saved (leave blank to keep it)', '2FA сохранён (оставьте пустым, чтобы не менять)') : vaultText('JBSWY3DPEHPK3PXP or otpauth://…', 'JBSWY3DPEHPK3PXP или otpauth://…');
      el('credCancelEdit').hidden = false;
    };
    const delBtn = make('button', '', '×');
    delBtn.title = vaultText('Delete', 'Удалить');
    delBtn.onclick = async () => {
      if (!confirm((vaultTextEnglish ? `Delete the sign-in for ${c.site} (${c.login})?` : `Удалить вход ${c.site} (${c.login})?`))) return;
      try {
        const res = await request('cred_delete', { id: owner.id, cred_id: c.id });
        if (owner!==credsProfile) return;
        renderCredsList(res.credentials || []);
        await refresh(true);
      } catch (e) { credMsg(e.message, true); }
    };
    acts.append(editBtn, delBtn);
    row.append(info, acts);
    root.append(row);
  }
}
el('credCancelEdit').onclick = resetCredForm;
el('credForm').onsubmit = async e => {
  e.preventDefault();
  if (!credsProfile || el('credSaveBtn').disabled) return;
  const owner=credsProfile;
  el('credSaveBtn').disabled=true;
  try {
    const payload = {
      id: credsProfile.id,
      site: el('credSite').value.trim(),
      login: el('credLogin').value.trim(),
      note: el('credNote').value.trim(),
    };
    if (editingCredId !== null) payload.cred_id = editingCredId;
    if (el('credPassword').value) payload.password = el('credPassword').value;
    if (el('credTotp').value.trim()) payload.totp = el('credTotp').value.trim();
    const res = await request('cred_save', payload);
    if (owner!==credsProfile) return;
    resetCredForm();
    renderCredsList(res.credentials || []);
    credMsg(vaultText('Saved to vault.', 'Сохранено в сейфе.'));
    await refresh(true);
  } catch (err) {
    if (owner===credsProfile) credMsg(err.message, true);
  } finally { el('credSaveBtn').disabled=false; }
};


// Quick Local 2FA Converter Dialog
let totpQuickTimer = null;
let totpQuickRawCode = '';
async function refreshQuickTotp() {
  if (!el('totpDialog').open) { clearInterval(totpQuickTimer); return; }
  const version = ++totpVersion;
  const secret = el('totpQuickInput').value.trim();
  if (!secret) {
    el('totpQuickBox').hidden = true;
    el('totpQuickErr').hidden = true;
    return;
  }
  try {
    const r = await request('totp_preview', { secret });
    if (version!==totpVersion || !el('totpDialog').open) return;
    totpQuickRawCode = r.code;
    el('totpQuickCode').textContent = `${r.code.slice(0, 3)} ${r.code.slice(3)}`;
    el('totpQuickBar').value = r.remaining;
    el('totpQuickSec').textContent = (vaultTextEnglish ? `${r.remaining}s` : `${r.remaining}с`);
    el('totpQuickBox').hidden = false;
    el('totpQuickErr').hidden = true;
  } catch (e) {
    if (version!==totpVersion || !el('totpDialog').open) return;
    totpQuickRawCode='';
    el('totpQuickBox').hidden = true;
    el('totpQuickErr').textContent = e.message;
    el('totpQuickErr').hidden = false;
  }
}
el('totpToolBtn').onclick = () => {
  el('totpQuickInput').value = '';
  el('totpQuickBox').hidden = true;
  el('totpQuickErr').hidden = true;
  el('totpDialog').showModal();
  el('totpQuickInput').focus();
  clearInterval(totpQuickTimer);
  totpQuickTimer = setInterval(refreshQuickTotp, 1000);
};
el('totpQuickInput').oninput = () => {
  totpQuickRawCode=''; el('totpQuickBox').hidden=true; refreshQuickTotp();
};
el('totpQuickCopy').onclick = async () => {
  if (!totpQuickRawCode) return;
  await navigator.clipboard.writeText(totpQuickRawCode);
  el('totpQuickCopy').textContent = vaultText('Copied!', 'Скопировано!');
  setTimeout(() => { el('totpQuickCopy').textContent = vaultText('Copy code', 'Копировать код'); }, 1400);
};


let totpVersion = 0;
el('totpDialog').onclose = () => {
  ++totpVersion;
  clearInterval(totpQuickTimer);
  totpQuickRawCode = el('totpQuickCode').textContent = el('totpQuickInput').value = '';
};
el('credsDialog').onclose = () => {
  clearInterval(totpTimer);
  credsProfile = null;
  resetCredForm();
  el('credsList').replaceChildren();
  el('credMsg').textContent = '';
};

el('backupVault').onclick = async () => {
  const owner=credsProfile;
  try {
    const r=await request('cred_backup',{id:owner.id});
    if (owner!==credsProfile) return;
    const link=make('a');
    link.download='SwarmIt-'+owner.number+'.swarm';
    link.href=URL.createObjectURL(new Blob([r.archive],{type:'application/octet-stream'}));
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),2000);
    credMsg(vaultText('DPAPI protects the vault backup. Store it separately from the profile.', 'Копия сейфа защищена DPAPI. Храните её отдельно от профиля.'));
  } catch(e) { if (owner===credsProfile) credMsg(e.message,true); }
};
el('restoreVault').onclick=()=>el('vaultFile').click();
el('vaultFile').onchange=async e=>{
  const owner=credsProfile;
  const file=e.target.files[0];
  e.target.value='';
  if (!file || !confirm(vaultText('Restore the empty vault for profile ', 'Восстановить пустой сейф профиля ')+owner.name+'?')) return;
  try {
    if (file.size>240000) throw Error(vaultText('Backup too large.', 'Копия слишком большая.'));
    const archive=await file.text();
    if (owner!==credsProfile) return;
    const r=await request('cred_restore',{id:owner.id,archive});
    if (owner!==credsProfile) return;
    await loadCreds(); credMsg(vaultText('Entries restored — ', 'Восстановлено записей — ')+r.count);
    await refresh(true);
  } catch(err) { if (owner===credsProfile) credMsg(err.message,true); }
};
