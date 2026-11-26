import { CozyAudioSynth } from '../vaultvale-obsidian/src/audio-synth';
import { CampfireFocusController, formatClock } from '../vaultvale-obsidian/src/focus-timer';
import { BIOMES } from '../vaultvale-obsidian/src/palettes';
import { renderPostcardDataUrl } from '../vaultvale-obsidian/src/postcard-export';
import {
  BiomeId,
  CompanionId,
  TimePhaseSetting,
  VaultValeSettings
} from '../vaultvale-obsidian/src/types';
import { NoteRecord, buildSnapshotFromRecords } from '../vaultvale-obsidian/src/vault-scanner';
import { WorldRenderer } from '../vaultvale-obsidian/src/world-renderer';

export function mountVaultValeWebSandbox(opts: {
  canvas: HTMLCanvasElement;
  inspectorTitle: HTMLElement;
  inspectorBody: HTMLElement;
  metricsHost: HTMLElement;
  timerLabel: HTMLElement;
  timerBtn: HTMLButtonElement;
  audioBtn: HTMLButtonElement;
  biomeSelect: HTMLSelectElement;
  writeBtn: HTMLButtonElement;
  exportBtn: HTMLButtonElement;
  companionHost: HTMLElement;
  skyHost: HTMLElement;
}): void {
  const now = Date.now();
  const day = 86400000;

  const baseRecords: NoteRecord[] = [
    { path: 'Daily/2026-11-26.md', basename: 'Daily Log', folder: 'Daily', mtime: now, wordCount: 160, completedTasks: 1, openTasks: 2, backlinks: 2 },
    { path: 'Architecture/Distributed Systems MOC.md', basename: 'Systems MOC', folder: 'Architecture', mtime: now - day, wordCount: 520, completedTasks: 3, openTasks: 0, backlinks: 14 },
    { path: 'Research/Design Notes.md', basename: 'Design Notes', folder: 'Research', mtime: now - 2 * day, wordCount: 410, completedTasks: 2, openTasks: 1, backlinks: 9 },
    { path: 'Projects/Field Guide.md', basename: 'Field Guide', folder: 'Projects', mtime: now - 3 * day, wordCount: 380, completedTasks: 2, openTasks: 1, backlinks: 7 },
    { path: 'Journal/Botany Log.md', basename: 'Botany Log', folder: 'Journal', mtime: now - 4 * day, wordCount: 290, completedTasks: 1, openTasks: 0, backlinks: 5 },
    { path: 'Archive/Reading 2026.md', basename: 'Reading 2026', folder: 'Archive', mtime: now - 6 * day, wordCount: 640, completedTasks: 4, openTasks: 0, backlinks: 11 }
  ];

  for (let i = 0; i < 20; i++) {
    baseRecords.push({
      path: `Research/Topic-${i + 1}.md`,
      basename: `Topic ${i + 1}`,
      folder: i % 2 === 0 ? 'Research' : 'Architecture',
      mtime: now - ((i % 5) + 1) * day,
      wordCount: 180,
      completedTasks: 1,
      openTasks: 1,
      backlinks: (i % 4) + 1
    });
  }

  // Web sandbox previews Pro visual polish cleanly so visitors see all 6 biomes & 4 strata live
  const settings: VaultValeSettings = {
    biome: 'meadow',
    companion: 'fox',
    timeOfDay: 'dusk',
    dailyWordGoal: 400,
    ambientSoundEnabled: false,
    soundRainMix: 0.45,
    soundVolume: 0.35,
    customFolderStratums: {},
    focusCompletedSessions: 2,
    focusSparks: 50,
    placedDecor: [{ id: 'd1', kind: 'lantern', xNorm: 0.14 }, { id: 'd2', kind: 'planter', xNorm: 0.38 }],
    license: {
      active: true,
      tier: 'pro',
      planLabel: 'Interactive Web Sandbox',
      licenseKey: 'WEB-PREVIEW',
      email: '',
      productId: 'web-demo',
      verifiedAt: now
    }
  };

  let snapshot = buildSnapshotFromRecords('HearthStudy', baseRecords, settings, now);
  const audioSynth = new CozyAudioSynth();
  const focusCtrl = new CampfireFocusController(
    settings.focusCompletedSessions,
    settings.focusSparks,
    (fs) => {
      opts.timerLabel.textContent = formatClock(fs.remainingSeconds);
      opts.timerBtn.textContent = fs.running ? 'Pause' : 'Ignite Focus';
      opts.timerBtn.classList.toggle('is-active', fs.running);
      renderer.updateData(snapshot, settings, fs);
    },
    (fs) => {
      settings.focusCompletedSessions = fs.completedSessions;
      settings.focusSparks = fs.focusSparks;
      audioSynth.playCompletionChime();
      renderMetrics();
    }
  );

  const renderer = new WorldRenderer(opts.canvas, snapshot, settings, focusCtrl.getState());

  function renderMetrics(): void {
    opts.metricsHost.textContent = '';
    const chips = [
      `${snapshot.totalNotes} notes`,
      `${snapshot.todayWords} words today`,
      `${snapshot.streakDays}d streak`,
      `${snapshot.completedTasks} tasks`
    ];
    for (const c of chips) {
      const span = document.createElement('span');
      span.className = 'sb-metric';
      span.textContent = c;
      opts.metricsHost.appendChild(span);
    }
  }

  function resync(): void {
    snapshot = buildSnapshotFromRecords('HearthStudy', baseRecords, settings, Date.now());
    renderMetrics();
    renderer.updateData(snapshot, settings, focusCtrl.getState());
  }

  // Populate biomes
  (Object.keys(BIOMES) as BiomeId[]).forEach((bid) => {
    const b = BIOMES[bid];
    const opt = document.createElement('option');
    opt.value = bid;
    opt.textContent = b.proOnly ? `${b.name} (Pro)` : `${b.name} (Free)`;
    if (bid === settings.biome) opt.selected = true;
    opts.biomeSelect.appendChild(opt);
  });

  opts.biomeSelect.addEventListener('change', () => {
    settings.biome = opts.biomeSelect.value as BiomeId;
    resync();
  });

  opts.writeBtn.addEventListener('click', () => {
    baseRecords[0].wordCount += 160;
    baseRecords[0].completedTasks += 1;
    baseRecords[0].mtime = Date.now();
    resync();
    opts.inspectorTitle.textContent = `Daily Log grown · ${snapshot.todayWords} words today`;
    opts.inspectorBody.textContent = 'Watch your 4 homestead garden beds sprout as daily writing increases.';
  });

  opts.timerBtn.addEventListener('click', () => focusCtrl.toggle());

  opts.audioBtn.addEventListener('click', () => {
    if (audioSynth.isActive()) {
      audioSynth.stop();
      opts.audioBtn.classList.remove('is-active');
      opts.audioBtn.textContent = 'Sound: Off';
    } else {
      audioSynth.start(settings.soundVolume, settings.soundRainMix);
      opts.audioBtn.classList.add('is-active');
      opts.audioBtn.textContent = 'Hearth Audio: On';
    }
  });

  opts.exportBtn.addEventListener('click', () => {
    const previewSettings: VaultValeSettings = {
      ...settings,
      license: { ...settings.license, active: false, tier: 'free' }
    };
    const url = renderPostcardDataUrl(renderer, snapshot, previewSettings);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `vaultvale-demo-${settings.biome}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  (['fox', 'owl', 'wisp', 'cat'] as CompanionId[]).forEach((cid) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = cid === settings.companion ? 'sb-chip is-selected' : 'sb-chip';
    btn.textContent = cid.charAt(0).toUpperCase() + cid.slice(1);
    btn.addEventListener('click', () => {
      opts.companionHost.querySelectorAll('.sb-chip').forEach((el) => el.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      settings.companion = cid;
      resync();
    });
    opts.companionHost.appendChild(btn);
  });

  (['dawn', 'day', 'dusk', 'night'] as TimePhaseSetting[]).forEach((tp) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = tp === settings.timeOfDay ? 'sb-chip is-selected' : 'sb-chip';
    btn.textContent = tp.charAt(0).toUpperCase() + tp.slice(1);
    btn.addEventListener('click', () => {
      opts.skyHost.querySelectorAll('.sb-chip').forEach((el) => el.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      settings.timeOfDay = tp;
      resync();
    });
    opts.skyHost.appendChild(btn);
  });

  opts.canvas.addEventListener('pointermove', (ev) => {
    const hit = renderer.hitTestClientPoint(ev.clientX, ev.clientY);
    renderer.setHoveredId(hit ? hit.id : null);
    opts.canvas.style.cursor = hit ? 'pointer' : 'default';
    if (hit) {
      opts.inspectorTitle.textContent = hit.title;
      opts.inspectorBody.textContent = hit.subtitle;
    }
  });

  opts.canvas.addEventListener('click', (ev) => {
    const hit = renderer.hitTestClientPoint(ev.clientX, ev.clientY);
    if (!hit) return;
    if (hit.id === 'campfire') {
      focusCtrl.toggle();
      return;
    }
    opts.inspectorTitle.textContent = `${hit.title}${hit.notePath ? ` -> ${hit.notePath}` : ''}`;
    opts.inspectorBody.textContent = hit.notePath
      ? `In Obsidian, clicking this landmark opens "${hit.notePath}" directly (${hit.subtitle}).`
      : hit.subtitle;
  });

  if (typeof ResizeObserver !== 'undefined' && opts.canvas.parentElement) {
    const ro = new ResizeObserver(() => renderer.resizeToContainer());
    ro.observe(opts.canvas.parentElement);
  }

  renderMetrics();
  renderer.startLoop();
}

(window as unknown as { mountVaultValeWebSandbox?: typeof mountVaultValeWebSandbox }).mountVaultValeWebSandbox =
  mountVaultValeWebSandbox;
