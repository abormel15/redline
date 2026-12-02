// SYNCSAFE86: a paused account server costs nothing. Stand-in Supabase (fakesb.js) with a pause switch; two devices.
const boot = require('./tw.js');
const SB = 'http://localhost:' + (process.env.FAKESB_PORT || 8790);
const J = async (p, init) => (await fetch(SB + p, init)).json(); const pause = m => J('/__pause?mode=' + m, { method: 'POST' });
(async () => { let A; try {
  await J('/__reset', { method: 'POST' });
  A = await boot({ init: `window.__rdSbUrl86 = '${SB}'; window.__rdSyDelays86 = [1500, 1500];` }); const { E, W, ok, pen, tapRail, clean } = A;
  const openSettings = async (D) => { await D.E(() => { const it = window.moreItems().find(i => i && /Settings/.test(i.label)); it && it.fn(); }); await D.W(400); };
  const tag = D => D.E(() => { const t = document.getElementById('syncTag'); return t.hidden ? '(hidden)' : t.textContent; });
  const sy = D => D.E(() => { const s = __rd.X.SY86(); return { down: s.down && s.down.kind, last: s.last && s.last.t, sess: !!__rd.X.sbSess(), on: __rd.X.CL86().on, dirty: __rd.X.CL86().dirty.size }; });
  const dlg = D => D.E(() => { const m = [...document.querySelectorAll('.scrim .modal')].pop(); return m ? { h: (m.querySelector('h3') || {}).textContent || '', t: m.textContent, dash: (m.querySelector('#syDash') || {}).href || '' } : null; });
  const waitFor = async (D, fn, ms) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > (ms || 15000)) return v; await D.W(400); } };
  // --- device A: a document with one stroke, an account, synced
  await A.openFx('docA.pdf'); await A.fitView(); await tapRail('pen'); const vb = await A.viewBox(); await pen.stroke([[vb.x + 200, vb.y + 200], [vb.x + 420, vb.y + 260]]); await W(900);
  const docA = await E(() => __rd.S.docId);
  await E(async () => { await __rd.X.sbSignUp('alex@x.test', 'redline123'); }); const links = await J('/__links');
  await A.pg.goto(A.pg.url().split('#')[0] + `#access_token=${links[0].access_token}&refresh_token=${links[0].refresh_token}&expires_in=3600&type=signup`); await A.pg.reload(); await W(5000);
  await E(() => { const b = document.getElementById('sbSkip'); if (b) b.click(); }); await W(300);
  await waitFor(A, async () => (await tag(A)) === 'In your account ✓', 20000);
  ok((await tag(A)) === 'In your account ✓' && (await sy(A)).on, 'A: signed in and synced', await tag(A));
  // --- Sync now while all is well
  const o1 = await E(async () => { const o = await __rd.X.syncNow86(); return o; }); let d = await dlg(A);
  ok(o1 && o1.ok === true && o1.left === 0 && /Everything is in sync ✓/.test(d.t) && /Last synced: today/.test(d.t), 'Sync now: “Everything is in sync ✓”, with the time', d.t.replace(/\s+/g, ' ').slice(0, 140)); await clean();
  await openSettings(A); const set1 = await E(() => ({ line: (document.getElementById('syLine') || {}).textContent || '', btn: !!document.getElementById('syNow') })); ok(/Last synced today/.test(set1.line) && /stay signed in/.test(set1.line) && set1.btn, 'Settings › Redline account shows when it last synced and a Sync now button', set1.line); await clean();

  // --- the server is paused; A keeps working
  await pause('on'); await A.fitView(); await clean(); if (await E(() => __rd.S.tool !== 'pen')) await tapRail('pen'); const vb2 = await A.viewBox(); await pen.stroke([[vb2.x + 200, vb2.y + 320], [vb2.x + 420, vb2.y + 380]]); await W(600); if ((await A.state()).n !== 2) { console.log('   (stroke 2 retry; tool', await E(() => __rd.S.tool), ')'); await E(() => __rd.setTool && __rd.setTool('pen')); await pen.stroke([[vb2.x + 220, vb2.y + 420], [vb2.x + 440, vb2.y + 470]]); await W(600); }
  await waitFor(A, async () => (await sy(A)).down, 15000); const s2 = await sy(A); d = await dlg(A);
  ok(s2.down === 'paused' && s2.sess, 'paused: Redline notices, and A is still signed in', s2);
  ok(d && /Your account server is paused/.test(d.h) && /Nothing is lost/.test(d.t) && /still signed in/.test(d.t) && /Resume project/.test(d.t), 'paused: one plain dialog says what it means and how to wake it', d && d.h); await clean();
  ok(/Account paused · kept on this device/.test(await tag(A)), 'paused: the tag on the document says the work is kept on this device', await tag(A));
  ok((await A.state()).n === 2, 'paused: the new stroke is in the document');
  // close and reopen the app while paused, with the short-lived sign-in token expired too
  await J('/__expire', { method: 'POST' }); await E(() => { const s = __rd.X.sbSess(); s.expires_at = 1; __rd.X.sbSave(s); }); await W(900); await A.pg.reload(); await W(6000);
  const s3 = await sy(A); ok(s3.sess, 'paused + token expired + app reopened: still signed in (no sign-in asked)', s3);
  d = await dlg(A); ok(d && /paused/.test(d.h), 'reopened while paused: told once more', d && d.h); await clean();
  ok((await A.state()).n === 2 && (await E(() => __rd.S.docId)) === docA, 'reopened while paused: the document opens from the device with both strokes');
  await openSettings(A); const set2 = await E(() => (document.getElementById('syLine') || {}).textContent || ''); ok(/Account server paused/.test(set2) && /kept on this device/.test(set2), 'Settings says the server is paused and the work is kept here', set2); await clean();
  const o2 = await E(() => __rd.X.syncNow86()); d = await dlg(A); ok(o2 && o2.down === 'paused' && /The account server is paused/.test(d.t) && /supabase\.com\/dashboard\/project\//.test(d.dash), 'Sync now while paused: says so, with a link to the dashboard', d.dash); await clean();
  ok((await sy(A)).sess, 'still signed in after Sync now on a paused server');
  // other shapes of "not there"
  await pause('junk401'); await E(() => __rd.X.syReconnect86()); await W(600); ok((await sy(A)).sess, 'a gateway page with status 401 does not sign anyone out', await sy(A));
  await pause('nocors'); await E(() => __rd.X.syReconnect86()); await W(800); const s4 = await sy(A); ok(s4.sess && s4.down === 'paused?', 'an answer the browser cannot read is recognised as “server there but not serving”', s4);
  await pause('dead'); await E(() => __rd.X.syReconnect86()); await W(800); const s5 = await sy(A); ok(s5.sess && s5.down === 'offline', 'no answer at all is treated as no connection', s5);

  // --- the server is resumed: A reconnects by itself and sends the stroke made meanwhile
  await pause('off'); const up = await waitFor(A, async () => { const s = await sy(A); return !s.down && s.on && (await tag(A)) === 'In your account ✓'; }, 20000);
  const s6 = await sy(A); ok(up && s6.sess && s6.on && !s6.down, 'resumed: A reconnects by itself, still signed in, no password typed', { ...s6, tag: await tag(A) });
  const st = await J('/__state'); const row = st.kv.find(r => r.path.endsWith('/d_' + docA)); const local = await E(id => (__rd.S.lib.find(x => x.id === id) || {}).updated, docA);
  ok(row && row.data && row.data.updated === local && JSON.stringify(row.data.state || '').length > 50, 'resumed: the account now holds the version with the stroke made while paused', row && { account: row.data.updated, device: local });

  await E(() => __rd.X.showFiles()); await W(400); await E(() => document.getElementById('flMore').click()); await W(300); const more = await E(() => [...document.querySelectorAll('.menu button')].map(b => b.textContent.trim())); ok(more.includes('Sync now'), 'Files › More has Sync now', more.slice(0, 4).join(' | ')); await clean();
  // --- device B: gets a full copy, then the server pauses again
  const B = await A.newDevice(); await B.E(() => __rd.X.showFiles()); await B.W(300); await B.E(async () => { await __rd.X.sbPassword('alex@x.test', 'redline123'); await __rd.X.sbAfterSignIn(); });
  await waitFor(B, async () => B.E(id => { const x = __rd.S.lib.find(d => d.id === id); return x && !x.remote; }, docA), 25000);
  const libB = await B.E(id => { const x = __rd.S.lib.find(d => d.id === id); return x ? { remote: !!x.remote, fail: !!x.pullFail } : null; }, docA); ok(libB && !libB.remote, 'B: the document came down to the second device (a full copy, not just a name)', libB);
  await pause('on'); await B.pg.reload(); await B.W(5000); await B.clean(); await B.E(() => __rd.X.showFiles()); await B.W(400); await B.E(id => __rd.X.openDoc86(id), docA); await B.W(2500); await B.clean();
  ok((await B.state()).n === 2 && (await sy(B)).sess, 'B while paused: opens it from the device with both strokes, still signed in', await sy(B));
  // --- a session that really is gone still signs out (and says so)
  await pause('off'); await B.E(() => { const s = __rd.X.sbSess(); s.refresh_token = 'gone'; s.expires_at = 1; __rd.X.sbSave(s); }); await B.E(() => __rd.X.syReconnect86().catch(() => {})); await B.W(900);
  const s7 = await sy(B); ok(!s7.sess, 'a session the sign-in service says is gone still signs out, as before', s7);
  ok((await B.state()).n === 2, 'and even then the document stays on the device');
  ok(A.errs.length === 0 && B.errs.length === 0, 'no page errors', [...A.errs, ...B.errs].slice(0, 3));
  } catch (e) { console.log('CRASH', e.message, (e.stack || '').split('\n')[1]); } await A.finish(); })();
