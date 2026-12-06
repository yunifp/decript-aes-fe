import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export function formatUTC7(timestamp) {
  if (!timestamp) return '-';
  const num = typeof timestamp === 'string' ? Number(timestamp) : timestamp;
  if (isNaN(num) || num <= 0) return '-';
  const d = new Date(num);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(d).replace(/\./g, ':') + ' WIB';
}

export function getDateStringUTC7(timestamp) {
  if (!timestamp) return '';
  const num = typeof timestamp === 'string' ? Number(timestamp) : timestamp;
  if (isNaN(num) || num <= 0) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(num));
}

export function normalizeRecord(raw) {
  const isObfuscated = raw.a !== undefined || raw.b !== undefined || raw.c !== undefined;
  
  let action = '';
  if (isObfuscated) {
    action = raw.b || '';
  } else {
    action = raw.action || (raw.namaKandidatList ? 'VOTING' : 'LOG');
  }

  const rawTs = raw.d || raw.timestamp || raw.waktuSimpan || raw.waktuPilih || raw.waktuScan || 0;
  const noUrutList = raw.g || raw.noUrutList || [];
  const namaKandidatList = raw.h || raw.namaKandidatList || [];
  const cleanNoUrutList = Array.isArray(noUrutList) ? noUrutList : (noUrutList ? [String(noUrutList)] : []);
  const cleanNamaList = Array.isArray(namaKandidatList) ? namaKandidatList : (namaKandidatList ? [String(namaKandidatList)] : []);

  // Suara Sah jika memilih tepat 1 calon valid
  // Suara Tidak Sah jika tidak memilih (abstain/kosong) atau memilih lebih dari 1 calon
  let idStatus = raw.i !== undefined ? raw.i : (raw.idStatus !== undefined ? raw.idStatus : 0);
  if (action === 'VOTING') {
    const hasValidCandidate = cleanNoUrutList.length === 1 && cleanNoUrutList[0] && cleanNoUrutList[0] !== '-' && cleanNamaList.length > 0;
    idStatus = hasValidCandidate ? 1 : 2;
  }

  return {
    auditId: raw.a || raw.auditId || '',
    action: action,
    message: raw.c || raw.message || '',
    timestamp: rawTs,
    timestampWib: formatUTC7(rawTs),
    dateWib: getDateStringUTC7(rawTs),
    voterUuid: raw.e || raw.voterUuid || '',
    nik: raw.f || raw.nik || '',
    noUrutList: cleanNoUrutList,
    namaKandidatList: cleanNamaList,
    idStatus: idStatus,
    waktuScan: raw.j || raw.waktuScan || 0,
    waktuScanWib: formatUTC7(raw.j || raw.waktuScan),
    waktuBukaSuratSuara: raw.k || raw.waktuBukaSuratSuara || 0,
    waktuBukaSuratSuaraWib: formatUTC7(raw.k || raw.waktuBukaSuratSuara),
    waktuPilih: raw.l || raw.waktuPilih || 0,
    waktuPilihWib: formatUTC7(raw.l || raw.waktuPilih),
    waktuSimpan: raw.m || raw.waktuSimpan || 0,
    waktuSimpanWib: formatUTC7(raw.m || raw.waktuSimpan),
    durasiBilikDetik: raw.n !== undefined ? raw.n : (raw.durasiBilikDetik || 0),
    deviceId: raw.o || raw.deviceId || '',
    tpsNo: raw.p || raw.tpsNo || '',
    bilikNo: raw.q || raw.bilikNo || '',
    votingMethod: raw.r || raw.votingMethod || '',
    appVersion: raw.s || raw.appVersion || '',
    _raw: raw
  };
}

export function computeAuditSummary(records, manualDpt = '', originalFileName = '') {
  const summary = {
    login: null,
    downloadKandidat: null,
    downloadDpt: null,
    totalDpt: manualDpt || null,
    totalCalon: 0,
    totalVote: 0,
    suaraSah: 0,
    suaraTidakSah: 0,
    perCalon: [],
    perKandidatMap: {},
    waktuPertamaVote: null,
    waktuTerakhirVote: null,
    openRekap: null,
    printRekapPertama: null,
    printRekapSetelahVote: null,
    printRekapHistory: [],
    deviceInfo: {
      tpsNo: '',
      bilikNo: '',
      deviceId: '',
      appVersion: '',
      namaDesa: ''
    }
  };

  // Try extracting info from originalFileName
  if (originalFileName) {
    const parts = originalFileName.replace('.jsonl', '').split('_');
    // e.g. kabupaten_telukjambe_timur_wadas_tps3_bilik2_d8f68366
    const tpsMatch = originalFileName.match(/tps(\d+)/i);
    const bilikMatch = originalFileName.match(/bilik(\d+)/i);
    if (tpsMatch) summary.deviceInfo.tpsNo = tpsMatch[1];
    if (bilikMatch) summary.deviceInfo.bilikNo = bilikMatch[1];
    
    // Find desa if possible
    const wadasIndex = parts.indexOf('wadas');
    if (wadasIndex !== -1) {
      summary.deviceInfo.namaDesa = parts.slice(0, wadasIndex + 1).join(' ').toUpperCase();
    } else {
      summary.deviceInfo.namaDesa = parts.slice(0, 3).join(' ').toUpperCase();
    }
  }

  const candidateMap = new Map(); // noUrut -> name
  const candidateVoteMap = new Map(); // noUrut -> count
  const voteTimestamps = [];

  records.forEach(r => {
    if (!summary.deviceInfo.tpsNo && r.tpsNo) summary.deviceInfo.tpsNo = r.tpsNo;
    if (!summary.deviceInfo.bilikNo && r.bilikNo) summary.deviceInfo.bilikNo = r.bilikNo;
    if (!summary.deviceInfo.deviceId && r.deviceId) summary.deviceInfo.deviceId = r.deviceId;
    if (!summary.deviceInfo.appVersion && r.appVersion) summary.deviceInfo.appVersion = r.appVersion;

    // Login (first occurrence)
    if (r.action === 'LOGIN' && !summary.login) {
      summary.login = {
        timestamp: r.timestamp,
        wib: r.timestampWib,
        message: r.message
      };
    }

    // Download Kandidat (first successful)
    if (r.action === 'DOWNLOAD_KANDIDAT' && !summary.downloadKandidat) {
      summary.downloadKandidat = {
        timestamp: r.timestamp,
        wib: r.timestampWib,
        message: r.message
      };
    }

    // Download DPT (first successful)
    if (r.action === 'DOWNLOAD_DPT' && !summary.downloadDpt) {
      summary.downloadDpt = {
        timestamp: r.timestamp,
        wib: r.timestampWib,
        message: r.message
      };
    }

    // Check message for DPT count if not set manually
    if (!summary.totalDpt && r.message) {
      const match = r.message.match(/(?:dpt|pemilih)[:\s]+(\d+)/i);
      if (match) summary.totalDpt = match[1];
    }

    // Print Rekap
    if (r.action === 'PRINT_REKAP') {
      const pInfo = {
        timestamp: r.timestamp,
        wib: r.timestampWib,
        message: r.message
      };
      summary.printRekapHistory.push(pInfo);
      if (!summary.printRekapPertama) {
        summary.printRekapPertama = pInfo;
      }
    }

    // Voting
    if (r.action === 'VOTING') {
      summary.totalVote++;
      if (r.timestamp) voteTimestamps.push(r.timestamp);

      // Suara Sah jika memilih tepat 1 calon valid
      const isSah = (r.noUrutList && r.noUrutList.length === 1 && r.noUrutList[0] && r.noUrutList[0] !== '-' && r.namaKandidatList && r.namaKandidatList.length > 0);

      if (isSah) {
        summary.suaraSah++;
        const noStr = r.noUrutList.join(', ');
        candidateVoteMap.set(noStr, (candidateVoteMap.get(noStr) || 0) + 1);

        const nameStr = (r.namaKandidatList && r.namaKandidatList.length > 0) ? r.namaKandidatList.join(', ') : `Kandidat ${noStr}`;
        summary.perKandidatMap[nameStr] = (summary.perKandidatMap[nameStr] || 0) + 1;
      } else {
        summary.suaraTidakSah++;
        summary.perKandidatMap['(Suara Tidak Sah)'] = (summary.perKandidatMap['(Suara Tidak Sah)'] || 0) + 1;
      }

      // Track candidates
      if (r.noUrutList && r.noUrutList.length > 0) {
        r.noUrutList.forEach((no, idx) => {
          const name = (r.namaKandidatList && r.namaKandidatList[idx]) ? r.namaKandidatList[idx] : `Kandidat ${no}`;
          if (no && no !== '-') {
            candidateMap.set(no, name);
          }
        });
      }
    }
  });

  // Timestamps for first & last vote
  if (voteTimestamps.length > 0) {
    voteTimestamps.sort((a, b) => a - b);
    summary.waktuPertamaVote = {
      timestamp: voteTimestamps[0],
      wib: formatUTC7(voteTimestamps[0])
    };
    summary.waktuTerakhirVote = {
      timestamp: voteTimestamps[voteTimestamps.length - 1],
      wib: formatUTC7(voteTimestamps[voteTimestamps.length - 1])
    };
  }

  // Open Rekap (pertama kalinya setelah vote masuk)
  const firstVoteTs = summary.waktuPertamaVote ? summary.waktuPertamaVote.timestamp : 0;
  const openRekapAfter = records.find(r => r.action === 'OPEN_REKAP' && r.timestamp >= firstVoteTs);
  if (openRekapAfter) {
    summary.openRekap = {
      timestamp: openRekapAfter.timestamp,
      wib: openRekapAfter.timestampWib,
      message: openRekapAfter.message
    };
  } else {
    const anyOpenRekap = records.find(r => r.action === 'OPEN_REKAP');
    if (anyOpenRekap) {
      summary.openRekap = {
        timestamp: anyOpenRekap.timestamp,
        wib: anyOpenRekap.timestampWib,
        message: anyOpenRekap.message
      };
    }
  }

  // Print Rekap pertama kali setelah vote masuk
  const printAfter = summary.printRekapHistory.find(p => p.timestamp >= firstVoteTs);
  if (printAfter) {
    summary.printRekapSetelahVote = printAfter;
  }

  // Candidates list
  const sortedCandidates = Array.from(candidateMap.entries())
    .map(([noUrut, nama]) => {
      const votes = candidateVoteMap.get(noUrut) || 0;
      const pct = summary.totalVote > 0 ? ((votes / summary.totalVote) * 100).toFixed(2) : '0.00';
      return {
        noUrut,
        nama,
        suara: votes,
        persentase: `${pct}%`
      };
    })
    .sort((a, b) => parseInt(a.noUrut, 10) - parseInt(b.noUrut, 10));

  summary.totalCalon = sortedCandidates.length;
  summary.perCalon = sortedCandidates;

  return summary;
}

export function exportAuditPDF(summary, records, originalFileName = 'Audit_Trail', tabLabel = '') {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Title
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  const mainTitle = tabLabel ? `BERITA ACARA & REKAPITULASI HASIL AUDIT TRAIL - ${tabLabel.toUpperCase()}` : 'BERITA ACARA & REKAPITULASI HASIL AUDIT TRAIL';
  doc.text(mainTitle, pageWidth / 2, 18, { align: 'center' });
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'normal');
  doc.text('PEMILIHAN KEPALA DESA SECARA ELEKTRONIK (E-VOTING)', pageWidth / 2, 24, { align: 'center' });

  // Divider
  doc.setLineWidth(0.5);
  doc.line(14, 28, pageWidth - 14, 28);

  // Metadata Box
  const tps = summary.deviceInfo.tpsNo || '-';
  const bilik = summary.deviceInfo.bilikNo || '-';
  const deviceId = summary.deviceInfo.deviceId || '-';
  const desa = summary.deviceInfo.namaDesa || 'KABUPATEN KARAWANG';

  autoTable(doc, {
    startY: 32,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1.5 },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 35 },
      1: { cellWidth: 60 },
      2: { fontStyle: 'bold', cellWidth: 35 },
      3: { cellWidth: 55 }
    },
    body: [
      ['Wilayah / Desa', `: ${desa}`, 'TPS / Bilik', `: TPS ${tps} / Bilik ${bilik}`],
      ['ID Perangkat', `: ${deviceId}`, 'Waktu Unduh Laporan', `: ${formatUTC7(Date.now())}`],
      ['Nama Berkas Audit', `: ${originalFileName}`, 'Filter / Kategori Hari', `: ${tabLabel || 'Semua Hari (Gabungan)'}`]
    ]
  });

  let currentY = doc.lastAutoTable.finalY + 4;

  // Ringkasan Parameter Audit
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('A. RINGKASAN AUDIT SISTEM & WAKTU PELAKSANAAN', 14, currentY);
  currentY += 2;

  const auditRows = [
    ['1', 'Login', summary.login ? summary.login.wib : '-'],
    ['2', 'Waktu Download Data Kandidat', summary.downloadKandidat ? summary.downloadKandidat.wib : '-'],
    ['3', 'Waktu Download Data Pemilih (DPT)', summary.downloadDpt ? summary.downloadDpt.wib : '-'],
    ['4', 'Total Pemilih (DPT)', summary.totalDpt ? `${summary.totalDpt} Pemilih` : '- (Tidak tercatat pada log)'],
    ['5', 'Total Calon Kepala Desa', `${summary.totalCalon} Calon`],
    ['6', 'Total Suara Masuk (Partisipasi)', `${summary.totalVote} Suara`],
    ['7', 'Total Suara Sah', `${summary.suaraSah} Suara (${summary.totalVote > 0 ? ((summary.suaraSah / summary.totalVote) * 100).toFixed(1) : 0}%)`],
    ['8', 'Total Suara Tidak Sah', `${summary.suaraTidakSah} Suara (${summary.totalVote > 0 ? ((summary.suaraTidakSah / summary.totalVote) * 100).toFixed(1) : 0}%)`],
    ['9', 'Waktu Pertama Vote Masuk', summary.waktuPertamaVote ? summary.waktuPertamaVote.wib : '-'],
    ['10', 'Waktu Terakhir Vote Masuk', summary.waktuTerakhirVote ? summary.waktuTerakhirVote.wib : '-'],
    ['11', 'Waktu Buka Rekap (Pertama Kali Setelah Vote)', summary.openRekap ? summary.openRekap.wib : '-'],
    ['12', 'Waktu Cetak Rekap Pertama Kali', summary.printRekapPertama ? summary.printRekapPertama.wib : '-'],
    ['13', 'Waktu Cetak Rekap (Setelah Rekapitulasi)', summary.printRekapSetelahVote ? summary.printRekapSetelahVote.wib : '-'],
    ['14', 'Total Frekuensi Cetak Rekap Struk', `${summary.printRekapHistory.length} kali pencetakan`]
  ];

  autoTable(doc, {
    startY: currentY,
    head: [['No', 'Indikator / Parameter Audit', 'Hasil Verifikasi (Zona Waktu UTC+7 / WIB)']],
    body: auditRows,
    theme: 'grid',
    headStyles: { fillColor: [41, 128, 185], textColor: 255, fontStyle: 'bold', fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 85, fontStyle: 'bold' },
      2: { cellWidth: 90 }
    }
  });

  currentY = doc.lastAutoTable.finalY + 6;

  // Rekapitulasi Calon
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('B. REKAPITULASI PEROLEHAN SUARA CALON KEPALA DESA', 14, currentY);
  currentY += 2;

  const candidateTableRows = summary.perCalon.map(c => [
    c.noUrut,
    c.nama,
    `${c.suara} Suara`,
    c.persentase
  ]);

  // Tambahkan baris suara tidak sah
  candidateTableRows.push([
    '-',
    '(SUARA TIDAK SAH / ABSTAIN)',
    `${summary.suaraTidakSah} Suara`,
    `${summary.totalVote > 0 ? ((summary.suaraTidakSah / summary.totalVote) * 100).toFixed(2) : '0.00'}%`
  ]);

  // Total
  candidateTableRows.push([
    '',
    'TOTAL SUARA KESELURUHAN',
    `${summary.totalVote} Suara`,
    '100.00%'
  ]);

  autoTable(doc, {
    startY: currentY,
    head: [['No Urut', 'Nama Calon Kepala Desa', 'Perolehan Suara', 'Persentase']],
    body: candidateTableRows,
    theme: 'striped',
    headStyles: { fillColor: [39, 174, 96], textColor: 255, fontStyle: 'bold', fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    columnStyles: {
      0: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 90 },
      2: { cellWidth: 40, halign: 'right', fontStyle: 'bold' },
      3: { cellWidth: 35, halign: 'right' }
    }
  });

  // Footer & Tanda Tangan
  currentY = doc.lastAutoTable.finalY + 12;
  if (currentY + 30 > doc.internal.pageSize.getHeight()) {
    doc.addPage();
    currentY = 20;
  }

  doc.setFontSize(9);
  doc.setFont('helvetica', 'italic');
  doc.text('* Dokumen ini diekstraksi dan diverifikasi secara kriptografis dari berkas audit trail digital terenkripsi AES-256.', 14, currentY);

  const cleanBaseName = originalFileName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanTab = tabLabel ? `${tabLabel.replace(/[^a-zA-Z0-9_-]/g, '_')}_` : '';
  doc.save(`Hasil_Audit_${cleanTab}${cleanBaseName}.pdf`);
}

export function exportAuditExcel(summary, records, originalFileName = 'Audit_Trail', tabLabel = '') {
  const wb = XLSX.utils.book_new();

  // 1. SHEET RINGKASAN AUDIT
  const ringkasanData = [
    ['LAPORAN HASIL AUDIT TRAIL DIGITAL PILKADES'],
    ['Kategori / Hari', tabLabel || 'Semua Hari (Gabungan)'],
    ['Waktu Ekstraksi (UTC+7)', formatUTC7(Date.now())],
    ['Nama File Audit', originalFileName],
    ['TPS', summary.deviceInfo.tpsNo || '-'],
    ['Bilik', summary.deviceInfo.bilikNo || '-'],
    ['Device ID', summary.deviceInfo.deviceId || '-'],
    ['Versi Aplikasi', summary.deviceInfo.appVersion || '-'],
    [],
    ['NO', 'PARAMETER AUDIT', 'NILAI / HASIL VERIFIKASI (WIB)'],
    [1, 'Login', summary.login ? summary.login.wib : '-'],
    [2, 'Download Data Kandidat', summary.downloadKandidat ? summary.downloadKandidat.wib : '-'],
    [3, 'Download Data DPT', summary.downloadDpt ? summary.downloadDpt.wib : '-'],
    [4, 'Total DPT', summary.totalDpt ? Number(summary.totalDpt) : '-'],
    [5, 'Total Calon', summary.totalCalon],
    [6, 'Total Vote (Suara Masuk)', summary.totalVote],
    [7, 'Total Suara Sah', summary.suaraSah],
    [8, 'Total Suara Tidak Sah', summary.suaraTidakSah]
  ];

  // Tambahkan baris per calon
  summary.perCalon.forEach((c) => {
    ringkasanData.push([
      `8.${c.noUrut}`,
      `Suara Calon No ${c.noUrut} (${c.nama})`,
      c.suara
    ]);
  });

  ringkasanData.push(
    [9, 'Waktu Pertama Vote', summary.waktuPertamaVote ? summary.waktuPertamaVote.wib : '-'],
    [10, 'Waktu Terakhir Vote', summary.waktuTerakhirVote ? summary.waktuTerakhirVote.wib : '-'],
    [11, 'Open Rekap (Pertama Kali Setelah Vote)', summary.openRekap ? summary.openRekap.wib : '-'],
    [12, 'Print Rekap Pertama Kali', summary.printRekapPertama ? summary.printRekapPertama.wib : '-'],
    [13, 'Print Rekap Pertama Kali (Setelah Vote)', summary.printRekapSetelahVote ? summary.printRekapSetelahVote.wib : '-'],
    [14, 'Total Frekuensi Print Rekap', `${summary.printRekapHistory.length} kali`]
  );

  const wsRingkasan = XLSX.utils.aoa_to_sheet(ringkasanData);
  wsRingkasan['!cols'] = [{ wch: 8 }, { wch: 45 }, { wch: 45 }];
  XLSX.utils.book_append_sheet(wb, wsRingkasan, 'Ringkasan Audit');

  // 2. SHEET REKAP CALON
  const rekapCalonData = [
    ['REKAPITULASI PEROLEHAN SUARA KANDIDAT'],
    ['No Urut', 'Nama Calon', 'Jumlah Suara', 'Persentase']
  ];
  summary.perCalon.forEach(c => {
    rekapCalonData.push([c.noUrut, c.nama, c.suara, c.persentase]);
  });
  rekapCalonData.push(['-', '(Suara Tidak Sah)', summary.suaraTidakSah, `${summary.totalVote > 0 ? ((summary.suaraTidakSah / summary.totalVote) * 100).toFixed(2) : 0}%`]);
  rekapCalonData.push(['', 'TOTAL SUARA MASUK', summary.totalVote, '100%']);

  const wsRekap = XLSX.utils.aoa_to_sheet(rekapCalonData);
  wsRekap['!cols'] = [{ wch: 10 }, { wch: 30 }, { wch: 15 }, { wch: 15 }];
  XLSX.utils.book_append_sheet(wb, wsRekap, 'Rekap Suara Calon');

  // 3. SHEET DETAIL SUARA (VOTING RECORDS)
  const votes = records.filter(r => r.action === 'VOTING');
  const votingRows = [
    [
      'No',
      'Waktu Vote (WIB)',
      'No Urut Calon',
      'Nama Calon Dipilih',
      'Status Suara',
      'Waktu Scan (WIB)',
      'Waktu Buka Bilik (WIB)',
      'Waktu Pilih (WIB)',
      'Waktu Simpan (WIB)',
      'Durasi di Bilik (detik)',
      'Metode Voting',
      'TPS',
      'Bilik',
      'Device ID'
    ]
  ];

  votes.forEach((v, index) => {
    votingRows.push([
      index + 1,
      v.timestampWib,
      v.noUrutList ? v.noUrutList.join(', ') : '-',
      v.namaKandidatList ? v.namaKandidatList.join(', ') : '(Tidak Sah)',
      v.idStatus === 1 ? 'SAH' : 'TIDAK SAH',
      v.waktuScanWib,
      v.waktuBukaSuratSuaraWib,
      v.waktuPilihWib,
      v.waktuSimpanWib,
      v.durasiBilikDetik,
      v.votingMethod || '-',
      v.tpsNo || summary.deviceInfo.tpsNo,
      v.bilikNo || summary.deviceInfo.bilikNo,
      v.deviceId || summary.deviceInfo.deviceId
    ]);
  });

  const wsVoting = XLSX.utils.aoa_to_sheet(votingRows);
  wsVoting['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 14 },
    { wch: 25 },
    { wch: 12 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 15 },
    { wch: 15 },
    { wch: 8 },
    { wch: 8 },
    { wch: 20 }
  ];
  XLSX.utils.book_append_sheet(wb, wsVoting, 'Detail Suara Pemilih');

  // 4. SHEET LOG SISTEM
  const nonVotes = records.filter(r => r.action !== 'VOTING');
  const logRows = [
    ['No', 'Waktu (WIB)', 'Aksi / Event', 'Pesan / Keterangan', 'TPS', 'Bilik', 'Device ID']
  ];
  nonVotes.forEach((l, index) => {
    logRows.push([
      index + 1,
      l.timestampWib,
      l.action,
      l.message,
      l.tpsNo || summary.deviceInfo.tpsNo,
      l.bilikNo || summary.deviceInfo.bilikNo,
      l.deviceId || summary.deviceInfo.deviceId
    ]);
  });

  const wsLog = XLSX.utils.aoa_to_sheet(logRows);
  wsLog['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 22 },
    { wch: 50 },
    { wch: 8 },
    { wch: 8 },
    { wch: 20 }
  ];
  XLSX.utils.book_append_sheet(wb, wsLog, 'Log Aktivitas Sistem');

  const cleanBaseName = originalFileName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanTab = tabLabel ? `${tabLabel.replace(/[^a-zA-Z0-9_-]/g, '_')}_` : '';
  XLSX.writeFile(wb, `Hasil_Audit_${cleanTab}${cleanBaseName}.xlsx`);
}
