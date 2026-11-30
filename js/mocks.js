// js/mocks.js - Full Mocks Hub (720-Mark National Benchmark Papers, Sprints, NTA Modal & Configurator)
window.App = window.App || {};

Object.assign(window.App, {
  async showMocksHub() {
    this.showView('mocksHubView');
    await this.updateMockKpis();
    await this.renderMockHistoryTable();
  },

  async ensureSeedQuestionsInMemory() {
    if (window.PREPWISE_SEED_QUESTIONS && window.PREPWISE_SEED_QUESTIONS.length) {
      return window.PREPWISE_SEED_QUESTIONS;
    }
    return new Promise((resolve) => {
      const existing = document.getElementById('seedPackScript');
      if (existing && existing.src && window._seedPackLoadState !== 'loaded' && window._seedPackLoadState !== 'error') {
        const finish = () => {
          existing.removeEventListener('load', finish);
          existing.removeEventListener('error', finish);
          resolve(window.PREPWISE_SEED_QUESTIONS || []);
        };
        existing.addEventListener('load', finish);
        existing.addEventListener('error', finish);
        return;
      }
      const script = document.createElement('script');
      script.src = 'data/seed_pack.js';
      script.onload = () => {
        window._seedPackLoadState = 'loaded';
        script.remove();
        resolve(window.PREPWISE_SEED_QUESTIONS || []);
      };
      script.onerror = () => {
        window._seedPackLoadState = 'error';
        script.remove();
        resolve([]);
      };
      document.head.appendChild(script);
    });
  },

  async _fetchMockPool(dbQueryFn, seedPredicate) {
    await this.ensureReady();
    let dbResults = [];
    try {
      if (window.db && db.questions) {
        dbResults = await dbQueryFn(db.questions);
      }
    } catch (e) {
      console.warn('Mock DB query notice, using offline seed fallback:', e);
    }

    let seedMatches = [];
    if (window.PREPWISE_SEED_QUESTIONS && window.PREPWISE_SEED_QUESTIONS.length) {
      seedMatches = window.PREPWISE_SEED_QUESTIONS.filter(seedPredicate);
    } else if (!dbResults || dbResults.length < 50) {
      const loadedSeed = await this.ensureSeedQuestionsInMemory();
      if (loadedSeed && loadedSeed.length) {
        seedMatches = loadedSeed.filter(seedPredicate);
      }
    }

    if (!seedMatches.length) return dbResults || [];
    if (!dbResults || !dbResults.length) return seedMatches;

    const merged = new Map();
    dbResults.forEach(q => merged.set(q.id, q));
    seedMatches.forEach(q => {
      if (!merged.has(q.id)) merged.set(q.id, q);
    });
    return [...merged.values()];
  },

  async updateMockKpis() {
    let allSessions = [];
    try {
      if (window.db && db.sessions) {
        allSessions = await db.sessions.toArray();
      }
    } catch (e) {
      console.warn('updateMockKpis notice:', e);
    }

    // Strictly include actual mock exams (exclude timed marathons and chapter drills)
    const mockSessions = allSessions.filter(s => s && (s.isMock === true || s.isMock === 1));
    // Only full 720-mark papers qualify for the /720 average and AIR prediction
    const fullMocks = mockSessions.filter(s => s.maxMarks === 720);
    const sprintCount = mockSessions.length - fullMocks.length;

    const countEl = document.getElementById('kpiMockAttempts');
    const avgEl = document.getElementById('kpiAvgScore');
    const rankEl = document.getElementById('kpiRankEstimate');

    if (countEl) {
      countEl.textContent = sprintCount > 0
        ? `${fullMocks.length} Full (${sprintCount} Sprints)`
        : `${fullMocks.length} Papers`;
    }

    if (fullMocks.length) {
      const totalScore = fullMocks.reduce((acc, s) => acc + (Number(s.netMarks) || 0), 0);
      const avg = Math.round(totalScore / fullMocks.length);
      if (avgEl) avgEl.textContent = `${avg} / 720`;

      // Project NEET All-India Rank strictly from full 720-mark average
      let estRank = 'AIR ~35,000+';
      if (avg >= 700) estRank = 'AIR 1 - 150 (AIIMS Delhi)';
      else if (avg >= 680) estRank = 'AIR 151 - 1,500 (Top Central GMC)';
      else if (avg >= 650) estRank = 'AIR 1,501 - 8,000 (Top State GMC)';
      else if (avg >= 600) estRank = 'AIR 8,001 - 22,000 (Govt Medical College)';
      else if (avg >= 550) estRank = 'AIR 22,001 - 50,000 (State Quota / Semi-Govt)';
      else estRank = 'Subtopic Revision Recommended';

      if (rankEl) rankEl.textContent = estRank;
    } else {
      if (avgEl) avgEl.textContent = '— / 720';
      if (rankEl) rankEl.textContent = sprintCount > 0 ? 'Need 720-Mark Paper' : 'Ready to Predict';
    }
  },

  async renderMockHistoryTable() {
    let allSessions = [];
    try {
      if (window.db && db.sessions) {
        allSessions = await db.sessions.reverse().toArray();
      }
    } catch (e) {
      console.warn('renderMockHistoryTable notice:', e);
    }

    const mockSessions = allSessions.filter(s => s && (s.isMock === true || s.isMock === 1));
    const container = document.getElementById('fullMockHistoryList');
    if (!container) return;

    if (!mockSessions.length) {
      container.innerHTML = '<div class="empty">No full-length mock exams or subject sprints submitted yet. Launch Mock 01 above to establish your baseline score.</div>';
      return;
    }

    container.innerHTML = `
      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:13px;text-align:left;">
          <thead>
            <tr style="border-bottom:2px solid var(--line);color:var(--muted);">
              <th style="padding:10px 8px">Exam Title</th>
              <th style="padding:10px 8px">Marks Scored</th>
              <th style="padding:10px 8px">Accuracy</th>
              <th style="padding:10px 8px">Standing / Projection</th>
              <th style="padding:10px 8px">Completed At</th>
            </tr>
          </thead>
          <tbody>
            ${mockSessions.map(s => {
              const maxM = Number(s.maxMarks) || 720;
              const ratio = maxM > 0 ? (s.netMarks / maxM) : 0;
              let proj = '';
              if (maxM === 720) {
                proj = 'State Quota GMC';
                if (s.netMarks >= 680) proj = 'AIIMS / Central GMC';
                else if (s.netMarks >= 650) proj = 'Top State GMC';
                else if (s.netMarks >= 600) proj = 'Govt Medical College';
                else if (s.netMarks < 500) proj = 'Needs Revision';
              } else {
                const pct = Math.max(0, Math.round(ratio * 100));
                if (pct >= 85) proj = `Strong Sprint (${pct}%)`;
                else if (pct >= 70) proj = `Good Pace (${pct}%)`;
                else proj = `Sprint · Needs Review (${pct}%)`;
              }

              return `
                <tr style="border-bottom:1px solid var(--line);">
                  <td style="padding:12px 8px;font-weight:700;">${s.title}</td>
                  <td style="padding:12px 8px;"><b style="color:${ratio >= 0.833 ? 'var(--emerald)' : 'var(--ink)'}">${s.netMarks}</b> / ${maxM}</td>
                  <td style="padding:12px 8px;"><span class="tag">${s.accuracy}%</span></td>
                  <td style="padding:12px 8px;color:var(--teal);font-weight:600;">${proj}</td>
                  <td style="padding:12px 8px;color:var(--muted);">${s.date}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  },

  showNtaInstructions(preset) {
    this.pendingMockPreset = preset;
    const modal = document.getElementById('ntaInstructionsModal');
    const chk = document.getElementById('ntaAgreeCheckbox');
    const btn = document.getElementById('ntaBeginExamBtn');
    const title = document.getElementById('ntaModalExamTitle');
    if (chk) chk.checked = false;
    if (btn) {
      btn.disabled = true;
      btn.style.opacity = '0.5';
      btn.style.cursor = 'not-allowed';
    }
    if (title) {
      const names = {
        'standard_01': 'NEET Mock 01: All-India National Benchmark',
        'aiims_02': 'NEET Mock 02: AIIMS Super-Challenger Paper',
        'ncert_03': 'NEET Mock 03: NCERT Pure Line-by-Line Paper',
        'pyq_04': 'NEET Mock 04: Past 5-Year High-Yield Repeats',
        'trap_05': 'NEET Mock 05: Speed Trap & Negative-Bleed Buster'
      };
      title.textContent = names[preset] || 'Official NTA Full Mock Examination';
    }
    if (modal) modal.style.display = 'flex';
  },

  closeNtaInstructions() {
    const modal = document.getElementById('ntaInstructionsModal');
    if (modal) modal.style.display = 'none';
    this.pendingMockPreset = null;
  },

  toggleNtaBeginButton() {
    const chk = document.getElementById('ntaAgreeCheckbox');
    const btn = document.getElementById('ntaBeginExamBtn');
    if (btn && chk) {
      btn.disabled = !chk.checked;
      btn.style.opacity = chk.checked ? '1' : '0.5';
      btn.style.cursor = chk.checked ? 'pointer' : 'not-allowed';
    }
  },

  confirmAndLaunchFullMock() {
    const preset = this.pendingMockPreset || 'standard_01';
    this.closeNtaInstructions();
    this.executeFullMockLaunch(preset);
  },

  launchFullMockPreset(preset) {
    this.showNtaInstructions(preset);
  },

  async executeFullMockLaunch(preset) {
    this.showLoading('Assembling 200-Question Full Mock... 📝');
    try {
      const [pAll, cAll, bRaw, zRaw] = await Promise.all([
        this._fetchMockPool(qStore => qStore.where('subject').equals('Physics').toArray(), q => q.subject === 'Physics'),
        this._fetchMockPool(qStore => qStore.where('subject').equals('Chemistry').toArray(), q => q.subject === 'Chemistry'),
        this._fetchMockPool(qStore => qStore.where('subject').equals('Botany').toArray(), q => q.subject === 'Botany'),
        this._fetchMockPool(qStore => qStore.where('subject').equals('Zoology').toArray(), q => q.subject === 'Zoology')
      ]);

      let bAll = bRaw;
      let zAll = zRaw;
      if (!bAll.length && !zAll.length) {
        const bio = await this._fetchMockPool(qStore => qStore.where('subject').equals('Biology').toArray(), q => q.subject === 'Biology');
        bAll = bio.slice(0, Math.floor(bio.length / 2));
        zAll = bio.slice(Math.floor(bio.length / 2));
      }

      let pPool = this.shuffle(pAll);
      let cPool = this.shuffle(cAll);
      let bPool = this.shuffle(bAll);
      let zPool = this.shuffle(zAll);

      let title = 'NEET-UG Full Mock 01 (National Benchmark)';
      if (preset === 'aiims_02') {
        title = 'NEET Full Mock 02: AIIMS Challenger Paper';
        pPool.sort((a, b) => (b.difficulty === 'hard' ? 1 : 0) - (a.difficulty === 'hard' ? 1 : 0));
        cPool.sort((a, b) => (b.difficulty === 'hard' ? 1 : 0) - (a.difficulty === 'hard' ? 1 : 0));
      } else if (preset === 'ncert_03') {
        title = 'NEET Full Mock 03: NCERT Pure Line-by-Line';
        bPool.sort((a, b) => (b.question_type === 'statement_based' ? 1 : 0) - (a.question_type === 'statement_based' ? 1 : 0));
        zPool.sort((a, b) => (b.question_type === 'statement_based' ? 1 : 0) - (a.question_type === 'statement_based' ? 1 : 0));
      } else if (preset === 'pyq_04') {
        title = 'NEET Full Mock 04: Past 5-Year High-Yield Repeats';
      } else if (preset === 'trap_05') {
        title = 'NEET Full Mock 05: Speed Trap & Negative-Bleed Buster';
        pPool.sort((a, b) => (b.question_type === 'diagnostic_trap' ? 1 : 0) - (a.question_type === 'diagnostic_trap' ? 1 : 0));
        cPool.sort((a, b) => (b.question_type === 'diagnostic_trap' ? 1 : 0) - (a.question_type === 'diagnostic_trap' ? 1 : 0));
      }

      const pQs = pPool.slice(0, 50).map((q, i) => ({ ...q, subject: 'Physics', section: i < 35 ? 'A' : 'B', secIndex: i < 35 ? i + 1 : i - 34 }));
      const cQs = cPool.slice(0, 50).map((q, i) => ({ ...q, subject: 'Chemistry', section: i < 35 ? 'A' : 'B', secIndex: i < 35 ? i + 1 : i - 34 }));
      const bQs = bPool.slice(0, 50).map((q, i) => ({ ...q, subject: 'Botany', section: i < 35 ? 'A' : 'B', secIndex: i < 35 ? i + 1 : i - 34 }));
      const zQs = zPool.slice(0, 50).map((q, i) => ({ ...q, subject: 'Zoology', section: i < 35 ? 'A' : 'B', secIndex: i < 35 ? i + 1 : i - 34 }));

      const paper = [...pQs, ...cQs, ...bQs, ...zQs];
      this.hideLoading();
      if (!paper.length) {
        return alert('Could not assemble mock paper yet. Ensure data/seed_pack.js is present and try again.');
      }
      this.beginSession(paper, title, true, false, 200 * 60, true);
    } catch (e) {
      this.hideLoading();
      console.error('executeFullMockLaunch error:', e);
      alert('Unable to launch mock paper cleanly. Please try again.');
    }
  },

  async launchSubjectMock(subject, count, durationMins) {
    this.showLoading(`Loading ${subject} Paper (${count} Qs)... 🎯`);
    try {
      let questions = [];

      if (subject === 'Biology') {
        let [bAll, zAll] = await Promise.all([
          this._fetchMockPool(qStore => qStore.where('subject').equals('Botany').toArray(), q => q.subject === 'Botany'),
          this._fetchMockPool(qStore => qStore.where('subject').equals('Zoology').toArray(), q => q.subject === 'Zoology')
        ]);
        if (!bAll.length && !zAll.length) {
          const bio = await this._fetchMockPool(qStore => qStore.where('subject').equals('Biology').toArray(), q => q.subject === 'Biology');
          bAll = bio.slice(0, Math.floor(bio.length / 2));
          zAll = bio.slice(Math.floor(bio.length / 2));
        }
        const bSlice = this.shuffle(bAll).slice(0, 50).map((q, i) => ({ ...q, subject: 'Botany', section: i < 35 ? 'A' : 'B', secIndex: i < 35 ? i + 1 : i - 34 }));
        const zSlice = this.shuffle(zAll).slice(0, 50).map((q, i) => ({ ...q, subject: 'Zoology', section: i < 35 ? 'A' : 'B', secIndex: i < 35 ? i + 1 : i - 34 }));
        questions = [...bSlice, ...zSlice];
      } else {
        const all = await this._fetchMockPool(qStore => qStore.where('subject').equals(subject).toArray(), q => q.subject === subject);
        questions = this.shuffle(all).slice(0, count).map((q, i) => ({ ...q, subject, section: i < 35 ? 'A' : 'B', secIndex: i < 35 ? i + 1 : i - 34 }));
      }

      this.hideLoading();
      if (!questions.length) {
        return alert(`No ${subject} questions available yet. Please check data/seed_pack.js or try again.`);
      }
      this.beginSession(questions, `${subject} Complete Paper (${count} Qs)`, true, false, durationMins * 60, true);
    } catch (e) {
      this.hideLoading();
      console.error('launchSubjectMock error:', e);
      alert('Could not launch subject paper. Please try again.');
    }
  },

  startCustomMockModal() {
    const modal = document.getElementById('customMockModal');
    if (modal) modal.style.display = 'flex';
  },

  closeCustomMockModal() {
    const modal = document.getElementById('customMockModal');
    if (modal) modal.style.display = 'none';
  },

  async launchCustomMockFromModal() {
    const syllabus = document.getElementById('cmSyllabus').value;
    const count = Number(document.getElementById('cmCount').value);
    const timerMins = Number(document.getElementById('cmTimer').value);
    const diff = document.getElementById('cmDiff').value;

    this.closeCustomMockModal();
    this.showLoading(`Building Custom Mock (${count} Qs)... ⚡`);

    try {
      const seedPredicate = (q) => {
        if ((syllabus === '11' || syllabus === '12') && String(q.classNum) !== syllabus) return false;
        if (syllabus === 'PC' && q.subject !== 'Physics' && q.subject !== 'Chemistry') return false;
        if (syllabus === 'BIO' && q.subject !== 'Botany' && q.subject !== 'Zoology' && q.subject !== 'Biology') return false;
        if (diff !== 'mixed' && q.difficulty !== diff) return false;
        return true;
      };

      let all = await this._fetchMockPool(
        qStore => (syllabus === '11' || syllabus === '12')
          ? qStore.where('classNum').equals(syllabus).toArray()
          : qStore.toCollection().toArray(),
        seedPredicate
      );

      if (syllabus === 'PC') {
        all = all.filter(q => q.subject === 'Physics' || q.subject === 'Chemistry');
      } else if (syllabus === 'BIO') {
        all = all.filter(q => q.subject === 'Botany' || q.subject === 'Zoology' || q.subject === 'Biology');
      }
      if (diff !== 'mixed') {
        all = all.filter(q => q.difficulty === diff);
      }

      const selected = this.shuffle(all).slice(0, count).map((q, i) => ({
        ...q,
        section: 'A',
        secIndex: i + 1
      }));

      this.hideLoading();
      if (!selected.length) return alert('No questions found matching this filter.');

      const durationSec = timerMins > 0 ? timerMins * 60 : 0;
      this.beginSession(selected, `Custom NEET Mock (${selected.length} Qs)`, true, false, durationSec, false);
    } catch (e) {
      this.hideLoading();
      console.error('launchCustomMockFromModal error:', e);
      alert('Could not launch custom mock. Please try again.');
    }
  },

  // ==================== CBT EXAM & DRILL ENGINE ====================
});
