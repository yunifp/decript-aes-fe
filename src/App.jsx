/* eslint-disable no-useless-escape */
import { useState, useEffect, useMemo } from 'react'
import './App.css'
import {
  normalizeRecord,
  computeAuditSummary,
  exportAuditPDF,
  exportAuditExcel
} from './utils/auditHelper'

function App() {
  const [file, setFile] = useState(null)
  const [allRecords, setAllRecords] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [systemReady, setSystemReady] = useState(false)
  
  // 2 Filter Tanggal (Hari 1 & Hari 2)
  const [date1, setDate1] = useState('')
  const [date2, setDate2] = useState('')
  const [activeDayTab, setActiveDayTab] = useState('DAY1')
  
  const [manualDpt, setManualDpt] = useState('')
  const [activeTab, setActiveTab] = useState('SUMMARY')

  // Animasi booting sistem
  useEffect(() => {
    const timer = setTimeout(() => setSystemReady(true), 1200)
    return () => clearTimeout(timer)
  }, [])

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0])
      setError(null)
    }
  }

  const handleUpload = async (e) => {
    e.preventDefault()
    if (!file) return

    setLoading(true)
    setError(null)
    setAllRecords(null)

    const formData = new FormData()
    formData.append('file', file)
    if (date1) formData.append('date1', date1)
    if (date2) formData.append('date2', date2)

    try {
      await new Promise(resolve => setTimeout(resolve, 800))
      
      const response = await fetch('/api/decrypt', {
        method: 'POST',
        body: formData
      })
      
      const result = await response.json()
      
      if (!response.ok) {
        throw new Error(result.error || 'CRITICAL_SYSTEM_FAILURE: Gagal mendekripsi berkas.')
      }

      // Ambil seluruh data agar tidak terpotong
      const rawList = result.allData || result.data || []
      const normalizedData = rawList.map(r => r.timestampWib ? r : normalizeRecord(r))
      setAllRecords(normalizedData)
      
      // Default ke Hari 1 jika ada
      setActiveDayTab('DAY1')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Cari semua tanggal unik (UTC+7) dari data
  const availableDates = useMemo(() => {
    if (!allRecords) return []
    const dates = new Set()
    allRecords.forEach(r => {
      if (r.dateWib) dates.add(r.dateWib)
    })
    return Array.from(dates).sort()
  }, [allRecords])

  // Tanggal efektif untuk Hari 1 dan Hari 2
  const effectiveDate1 = useMemo(() => {
    if (date1) return date1
    return availableDates.length > 0 ? availableDates[0] : null
  }, [date1, availableDates])

  const effectiveDate2 = useMemo(() => {
    if (date2) return date2
    return availableDates.length > 1 ? availableDates[1] : null
  }, [date2, availableDates])

  // Pisahkan record per hari
  const day1Records = useMemo(() => {
    if (!allRecords || !effectiveDate1) return []
    return allRecords.filter(r => r.dateWib === effectiveDate1)
  }, [allRecords, effectiveDate1])

  const day2Records = useMemo(() => {
    if (!allRecords || !effectiveDate2) return []
    return allRecords.filter(r => r.dateWib === effectiveDate2)
  }, [allRecords, effectiveDate2])

  // Data aktif berdasarkan Day Tab yang dipilih
  const activeRecords = useMemo(() => {
    if (!allRecords) return []
    if (activeDayTab === 'DAY1') return day1Records
    if (activeDayTab === 'DAY2') return day2Records
    return allRecords // 'ALL'
  }, [allRecords, activeDayTab, day1Records, day2Records])

  // Label tab hari yang sedang aktif
  const currentTabLabel = useMemo(() => {
    if (activeDayTab === 'DAY1') return `Hari 1 (${effectiveDate1 || 'Prapemilihan'})`
    if (activeDayTab === 'DAY2') return `Hari 2 (${effectiveDate2 || 'Pemilihan'})`
    return 'Semua Hari (Gabungan)'
  }, [activeDayTab, effectiveDate1, effectiveDate2])

  // Ringkasan hasil audit yang dihitung otomatis untuk hari aktif
  const auditSummary = useMemo(() => {
    if (!activeRecords || activeRecords.length === 0) return null
    return computeAuditSummary(activeRecords, manualDpt, file ? file.name : '')
  }, [activeRecords, manualDpt, file])

  const handleDownloadPDF = () => {
    if (!auditSummary) return
    exportAuditPDF(auditSummary, activeRecords, file ? file.name : 'Audit_Trail', currentTabLabel)
  }

  const handleDownloadExcel = () => {
    if (!auditSummary) return
    exportAuditExcel(auditSummary, activeRecords, file ? file.name : 'Audit_Trail', currentTabLabel)
  }

  const handleResetDates = () => {
    setDate1('')
    setDate2('')
  }

  if (!systemReady) {
    return (
      <div className="container boot-sequence">
        <p>&gt; INITIALIZING SECURE AUDIT PROTOCOL...</p>
        <p>&gt; LOADING AES-256-GCM CRYPTO DECRYPTOR...</p>
        <p>&gt; SETTING TIMEZONE TO ASIA/JAKARTA (UTC+7)...</p>
        <p className="blink">&gt; ACCESS GRANTED_</p>
      </div>
    )
  }

  return (
    <div className="container crt">
      <div className="scanlines"></div>
      
      {/* HEADER LOGO */}
      <div className="logo-container" style={{ marginBottom: '0.8rem', opacity: 0.85 }}>
        <pre className="ascii-logo glitch" data-text="TEMBOK RATAPAN SOLO" style={{ fontSize: '9px' }}>
          {`
  _____ ___ __  __ ___  ___  _  __  ___    _ _____ _  ___  _   _  _   ___  ___  _    ___ 
 |_   _| __|  \\/  | _ )/ _ \\| |/ / | _ \\  / \\_   _/ \\| _ \\/ \\ | \\| | / __|/ _ \\| |  / _ \\
   | | | _|| |\\/| | _ \\ (_) | ' <  |   / / _ \\| |/ _ \\  _/ _ \\| .\` | \\__ \\ (_) | |_| (_) |
   |_| |___|_|  |_|___/\\___/|_|\\_\\ |_|_\\/_/ \\_\\_/_/ \\_\\_|/_/ \\_\\_|\\_||___/\\___/|____\\___/
          `}
        </pre>
      </div>

      <div className="logo-container">
        <pre className="ascii-logo glitch" data-text="BJORWI JOKOWI">
          {`
  ___    _  ___  ___  __      __ ___       _  ___  _  _____      __ ___ 
 | _ )  | |/ _ \\| _ \\ \\ \\    / /|_ _|   _ | |/ _ \\| |/ / _ \\ \\    / /|_ _|
 | _ \\  | | (_) |   /  \\ \\/\\/ /  | |   | || | (_) | ' < (_) | \\/\\/ /  | | 
 |___/ _/ |\\___/|_|_\\   \\_/\\_/  |___|   \\__/ \\___/|_|\\_\\___/ \\_/\\_/  |___|
      |__/                                                              
          `}
        </pre>
        <h2 className="subtitle">[ FORENSIC_AUDIT_TRAIL_DECODER // UTC+7 WIB ]</h2>
      </div>
      
      {/* FORM UPLOAD DAN PILIHAN 2 TANGGAL SEBELUM DECRYPT */}
      <form onSubmit={handleUpload} className="cyber-form">
        <div className="upload-box">
          <label className="custom-file-upload cyber-button">
            <input 
              type="file" 
              accept=".jsonl,.json" 
              onChange={handleFileChange} 
            />
            <span className="btn-text">
              {file ? `> TARGET_LOCKED: [ ${file.name} ]` : '> SELECT_ENCRYPTED_AUDIT_LOG (.JSONL)'}
            </span>
          </label>

          {/* Input 2 Tanggal (Hari 1 & Hari 2) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgba(0,20,0,0.4)', padding: '10px', border: '1px solid #005500' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.82rem', color: '#0f0', fontWeight: 'bold' }}>
                &gt; PILIH 2 TANGGAL AUDIT (HARI 1 & HARI 2) [OPSIONAL]:
              </span>
              {(date1 || date2) && (
                <button 
                  type="button" 
                  className="cyber-button"
                  style={{ padding: '2px 8px', fontSize: '10px' }}
                  onClick={handleResetDates}
                >
                  RESET
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '160px' }}>
                <label style={{ fontSize: '0.75rem', color: '#aaa', display: 'block', marginBottom: '3px' }}>
                  📅 Tanggal 1 (Hari 1 / Persiapan):
                </label>
                <input 
                  type="date" 
                  className="cyber-input"
                  value={date1}
                  onChange={(e) => setDate1(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>
              <div style={{ flex: 1, minWidth: '160px' }}>
                <label style={{ fontSize: '0.75rem', color: '#aaa', display: 'block', marginBottom: '3px' }}>
                  🗳️ Tanggal 2 (Hari 2 / Pemilihan):
                </label>
                <input 
                  type="date" 
                  className="cyber-input"
                  value={date2}
                  onChange={(e) => setDate2(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>
            </div>
            <span style={{ fontSize: '0.72rem', color: '#666' }}>
              * Jika dikosongkan, sistem otomatis mendeteksi 2 hari utama dari berkas dan memisahkannya ke dalam Tab Hari 1 & Hari 2.
            </span>
          </div>
          
          <button 
            className={`btn-submit cyber-button ${loading ? 'loading-glitch' : ''}`} 
            type="submit" 
            disabled={!file || loading}
          >
            <span className="btn-text">
              {loading ? '> DECRYPTING_AND_PARSING_DAYS...' : '> EXECUTE_DECRYPT_AUDIT'}
            </span>
          </button>
        </div>
      </form>

      {error && (
        <div className="error-msg glitch-error">
          <strong>[ FATAL_ERR ]</strong> {error}
        </div>
      )}

      {/* DASHBOARD HASIL AUDIT JIKA DATA SUDAH TERDEKRIPSI */}
      {allRecords && allRecords.length > 0 && (
        <div className="summary-container">
          
          {/* DAY TABS NAVIGATION (MODEL TAB 2 HARI) */}
          <div className="day-tab-nav">
            {effectiveDate1 && (
              <button
                type="button"
                className={`day-tab-button ${activeDayTab === 'DAY1' ? 'active' : ''}`}
                onClick={() => setActiveDayTab('DAY1')}
              >
                <span>📅 TAB HARI 1: {effectiveDate1}</span>
                <span className="day-tab-badge">{day1Records.length} Record (Persiapan / Setup)</span>
              </button>
            )}

            {effectiveDate2 && (
              <button
                type="button"
                className={`day-tab-button ${activeDayTab === 'DAY2' ? 'active' : ''}`}
                onClick={() => setActiveDayTab('DAY2')}
              >
                <span>🗳️ TAB HARI 2: {effectiveDate2}</span>
                <span className="day-tab-badge">{day2Records.length} Record (Pemilihan / Suara)</span>
              </button>
            )}

            <button
              type="button"
              className={`day-tab-button ${activeDayTab === 'ALL' ? 'active' : ''}`}
              onClick={() => setActiveDayTab('ALL')}
            >
              <span>🌐 SEMUA HARI (GABUNGAN)</span>
              <span className="day-tab-badge">{allRecords.length} Total Record</span>
            </button>
          </div>

          {/* ACTION BAR: DOWNLOAD PDF & EXCEL KHUSUS HARI YANG AKTIF */}
          <div className="action-bar">
            <button 
              onClick={handleDownloadPDF}
              className="cyber-button btn-action-pdf"
              style={{ fontWeight: 'bold' }}
            >
              &gt; 📄 DOWNLOAD_PDF [{currentTabLabel.toUpperCase()}]
            </button>
            <button 
              onClick={handleDownloadExcel}
              className="cyber-button btn-action-excel"
              style={{ fontWeight: 'bold' }}
            >
              &gt; 📊 DOWNLOAD_EXCEL [{currentTabLabel.toUpperCase()}]
            </button>
          </div>

          {/* METADATA PERANGKAT & TPS */}
          {auditSummary && (
            <div className="metadata-banner">
              <div>
                <strong>WILAYAH / DESA:</strong> {auditSummary.deviceInfo.namaDesa || 'KARAWANG'}
              </div>
              <div>
                <strong>TPS:</strong> {auditSummary.deviceInfo.tpsNo || '-'} | <strong>BILIK:</strong> {auditSummary.deviceInfo.bilikNo || '-'}
              </div>
              <div>
                <strong>DEVICE ID:</strong> {auditSummary.deviceInfo.deviceId || '-'}
              </div>
              <div>
                <strong>HARI AKTIF:</strong> <span style={{ color: '#0f0', fontWeight: 'bold' }}>{currentTabLabel}</span> ({activeRecords.length} Record)
              </div>
            </div>
          )}

          {/* GRID SUMMARY HASIL AUDIT */}
          {auditSummary && (
            <div className="summary-grid">
              
              {/* BOX 1: KRONOLOGI SISTEM & WAKTU PELAKSANAAN (UTC+7 / WIB) */}
              <div className="summary-box">
                <h3>[ KRONOLOGI_AUDIT_SISTEM - {currentTabLabel.toUpperCase()} ]</h3>
                <ul className="audit-list">
                  <li>
                    <span className="label">1. Login</span>
                    <span className="value highlight">
                      {auditSummary.login ? auditSummary.login.wib : '-'}
                    </span>
                  </li>
                  <li>
                    <span className="label">2. Download Data Kandidat</span>
                    <span className="value highlight">
                      {auditSummary.downloadKandidat ? auditSummary.downloadKandidat.wib : '-'}
                    </span>
                  </li>
                  <li>
                    <span className="label">3. Download Data DPT</span>
                    <span className="value highlight">
                      {auditSummary.downloadDpt ? auditSummary.downloadDpt.wib : '-'}
                    </span>
                  </li>
                  <li>
                    <span className="label">4. Waktu Pertama Vote</span>
                    <span className="value highlight">
                      {auditSummary.waktuPertamaVote ? auditSummary.waktuPertamaVote.wib : '-'}
                    </span>
                  </li>
                  <li>
                    <span className="label">5. Waktu Terakhir Vote</span>
                    <span className="value highlight">
                      {auditSummary.waktuTerakhirVote ? auditSummary.waktuTerakhirVote.wib : '-'}
                    </span>
                  </li>
                  <li>
                    <span className="label">6. Open Rekap (Setelah Vote)</span>
                    <span className="value highlight">
                      {auditSummary.openRekap ? auditSummary.openRekap.wib : '-'}
                    </span>
                  </li>
                  <li>
                    <span className="label">7. Print Rekap Pertama Kali</span>
                    <span className="value highlight">
                      {auditSummary.printRekapPertama ? auditSummary.printRekapPertama.wib : '-'}
                    </span>
                  </li>
                  {auditSummary.printRekapSetelahVote && (
                    <li>
                      <span className="label">8. Print Rekap (Setelah Vote)</span>
                      <span className="value highlight">
                        {auditSummary.printRekapSetelahVote.wib}
                      </span>
                    </li>
                  )}
                  <li>
                    <span className="label">9. Total Frekuensi Print Rekap</span>
                    <span className="value">
                      {auditSummary.printRekapHistory.length} Kali Pencetakan
                    </span>
                  </li>
                </ul>
              </div>

              {/* BOX 2: STATISTIK SUARA & PEROLEHAN KANDIDAT */}
              <div className="summary-box">
                <h3>[ REKAPITULASI_SUARA & PEROLEHAN_CALON ]</h3>
                <ul className="audit-list">
                  <li>
                    <span className="label">Total DPT (Pemilih Terdaftar)</span>
                    <span className="value">
                      <input 
                        type="number"
                        placeholder="Input DPT (opsional)"
                        value={manualDpt}
                        onChange={(e) => setManualDpt(e.target.value)}
                        className="cyber-input"
                        style={{ width: '130px', padding: '2px 6px', fontSize: '0.85rem', textAlign: 'right' }}
                      />
                    </span>
                  </li>
                  <li>
                    <span className="label">Total Calon Kepala Desa</span>
                    <span className="value highlight">{auditSummary.totalCalon} Calon</span>
                  </li>
                  <li>
                    <span className="label">Total Vote (Suara Masuk)</span>
                    <span className="value highlight">{auditSummary.totalVote} Suara</span>
                  </li>
                  <li>
                    <span className="label">Total Suara Sah</span>
                    <span className="value" style={{ color: '#00ffaa' }}>
                      {auditSummary.suaraSah} Suara ({auditSummary.totalVote > 0 ? ((auditSummary.suaraSah / auditSummary.totalVote) * 100).toFixed(1) : 0}%)
                    </span>
                  </li>
                  <li>
                    <span className="label">Total Suara Tidak Sah</span>
                    <span className="value" style={{ color: '#ff003c' }}>
                      {auditSummary.suaraTidakSah} Suara ({auditSummary.totalVote > 0 ? ((auditSummary.suaraTidakSah / auditSummary.totalVote) * 100).toFixed(1) : 0}%)
                    </span>
                  </li>
                </ul>

                <div style={{ marginTop: '1.2rem' }}>
                  <strong style={{ color: '#0f0', display: 'block', marginBottom: '8px', fontSize: '0.88rem' }}>
                    PEROLEHAN SUARA MASING-MASING CALON:
                  </strong>
                  {auditSummary.perCalon.length > 0 ? (
                    auditSummary.perCalon.map((c) => (
                      <div key={c.noUrut} className="candidate-progress-item">
                        <div className="candidate-progress-header">
                          <span>
                            <strong>No {c.noUrut}</strong> - {c.nama}
                          </span>
                          <span>
                            <strong>{c.suara}</strong> ({c.persentase})
                          </span>
                        </div>
                        <div className="progress-track">
                          <div 
                            className="progress-fill" 
                            style={{ width: c.persentase }}
                          />
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ color: '#888', fontStyle: 'italic', fontSize: '0.85rem' }}>
                      Tidak ada rekaman suara voting pada hari ini.
                    </div>
                  )}

                  {auditSummary.suaraTidakSah > 0 && (
                    <div className="candidate-progress-item">
                      <div className="candidate-progress-header" style={{ color: '#ff6688' }}>
                        <span>(Suara Tidak Sah / Abstain)</span>
                        <span>
                          <strong>{auditSummary.suaraTidakSah}</strong> (
                          {auditSummary.totalVote > 0 ? ((auditSummary.suaraTidakSah / auditSummary.totalVote) * 100).toFixed(2) : 0}%)
                        </span>
                      </div>
                      <div className="progress-track" style={{ borderColor: '#660022' }}>
                        <div 
                          className="progress-fill" 
                          style={{ 
                            width: `${auditSummary.totalVote > 0 ? ((auditSummary.suaraTidakSah / auditSummary.totalVote) * 100) : 0}%`,
                            background: '#ff003c',
                            boxShadow: '0 0 8px #ff003c'
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

            </div>
          )}

          {/* TAB NAVIGASI RINCIAN DATA */}
          {auditSummary && (
            <>
              <div className="tab-nav">
                <button 
                  className={`tab-button ${activeTab === 'SUMMARY' ? 'active' : ''}`}
                  onClick={() => setActiveTab('SUMMARY')}
                >
                  &gt; RINGKASAN_AUDIT
                </button>
                <button 
                  className={`tab-button ${activeTab === 'VOTES' ? 'active' : ''}`}
                  onClick={() => setActiveTab('VOTES')}
                >
                  &gt; LOG_PEMILIHAN ({activeRecords.filter(r => r.action === 'VOTING').length})
                </button>
                <button 
                  className={`tab-button ${activeTab === 'LOGS' ? 'active' : ''}`}
                  onClick={() => setActiveTab('LOGS')}
                >
                  &gt; LOG_SISTEM ({activeRecords.filter(r => r.action !== 'VOTING').length})
                </button>
                <button 
                  className={`tab-button ${activeTab === 'RAW' ? 'active' : ''}`}
                  onClick={() => setActiveTab('RAW')}
                >
                  &gt; RAW_JSON_PAYLOAD
                </button>
              </div>

              {/* ISI TAB */}
              <div className="terminal-window" style={{ marginTop: 0 }}>
                
                {/* TAB 1: SUMMARY TABLE */}
                {activeTab === 'SUMMARY' && (
                  <div className="terminal-body" style={{ maxHeight: 'none' }}>
                    <div style={{ marginBottom: '1rem', color: '#0f0', fontWeight: 'bold' }}>
                      === TABEL VERIFIKASI AUDIT TRAIL LENGKAP [{currentTabLabel.toUpperCase()}] ===
                    </div>
                    <table className="cyber-table">
                      <thead>
                        <tr>
                          <th style={{ width: '40px' }}>No</th>
                          <th>Indikator Parameter</th>
                          <th>Hasil Verifikasi (Waktu UTC+7 / WIB)</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>1</td>
                          <td>Login</td>
                          <td style={{ color: '#0f0' }}>{auditSummary.login ? auditSummary.login.wib : '-'}</td>
                        </tr>
                        <tr>
                          <td>2</td>
                          <td>Download Data Kandidat Jam Berapa</td>
                          <td style={{ color: '#0f0' }}>{auditSummary.downloadKandidat ? auditSummary.downloadKandidat.wib : '-'}</td>
                        </tr>
                        <tr>
                          <td>3</td>
                          <td>Download DPT Jam Berapa</td>
                          <td style={{ color: '#0f0' }}>{auditSummary.downloadDpt ? auditSummary.downloadDpt.wib : '-'}</td>
                        </tr>
                        <tr>
                          <td>4</td>
                          <td>Total DPT Berapa</td>
                          <td>{manualDpt ? `${manualDpt} Pemilih (Input Manual)` : (auditSummary.totalDpt ? `${auditSummary.totalDpt} Pemilih` : '-')}</td>
                        </tr>
                        <tr>
                          <td>5</td>
                          <td>Total Calon Berapa</td>
                          <td>{auditSummary.totalCalon} Calon Kepala Desa</td>
                        </tr>
                        <tr>
                          <td>6</td>
                          <td>Total Vote Berapa</td>
                          <td>{auditSummary.totalVote} Suara</td>
                        </tr>
                        <tr>
                          <td>7</td>
                          <td>Total Suara Sah Berapa</td>
                          <td style={{ color: '#00ffaa' }}>{auditSummary.suaraSah} Suara</td>
                        </tr>
                        <tr>
                          <td>8</td>
                          <td>Total Suara Tidak Sah Berapa</td>
                          <td style={{ color: '#ff003c' }}>{auditSummary.suaraTidakSah} Suara</td>
                        </tr>
                        {auditSummary.perCalon.map((c) => (
                          <tr key={c.noUrut}>
                            <td>8.{c.noUrut}</td>
                            <td>Suara Calon No {c.noUrut} ({c.nama})</td>
                            <td><strong>{c.suara} Suara</strong> ({c.persentase})</td>
                          </tr>
                        ))}
                        <tr>
                          <td>9</td>
                          <td>Waktu Pertama Vote Jam Berapa</td>
                          <td style={{ color: '#0f0' }}>{auditSummary.waktuPertamaVote ? auditSummary.waktuPertamaVote.wib : '-'}</td>
                        </tr>
                        <tr>
                          <td>10</td>
                          <td>Waktu Terakhir Vote Jam Berapa</td>
                          <td style={{ color: '#0f0' }}>{auditSummary.waktuTerakhirVote ? auditSummary.waktuTerakhirVote.wib : '-'}</td>
                        </tr>
                        <tr>
                          <td>11</td>
                          <td>Open Rekap Jam Berapa (Pertama Kali Setelah Vote Masuk)</td>
                          <td style={{ color: '#0f0' }}>{auditSummary.openRekap ? auditSummary.openRekap.wib : '-'}</td>
                        </tr>
                        <tr>
                          <td>12</td>
                          <td>Print Rekap Pertama Kali Jam Berapa</td>
                          <td style={{ color: '#0f0' }}>{auditSummary.printRekapPertama ? auditSummary.printRekapPertama.wib : '-'}</td>
                        </tr>
                        {auditSummary.printRekapSetelahVote && (
                          <tr>
                            <td>13</td>
                            <td>Print Rekap Pertama Kali (Setelah Pemilihan Selesai)</td>
                            <td style={{ color: '#0f0' }}>{auditSummary.printRekapSetelahVote.wib}</td>
                          </tr>
                        )}
                        <tr>
                          <td>14</td>
                          <td>Riwayat Cetak Rekap Keseluruhan</td>
                          <td>
                            {auditSummary.printRekapHistory.length > 0 ? (
                              auditSummary.printRekapHistory.map((p, i) => (
                                <div key={i}>
                                  - Cetak #{i + 1}: {p.wib}
                                </div>
                              ))
                            ) : '-'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                {/* TAB 2: VOTES TABLE */}
                {activeTab === 'VOTES' && (
                  <div className="terminal-body data-table-container">
                    <table className="cyber-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Waktu Vote (WIB)</th>
                          <th>Calon Dipilih</th>
                          <th>Status</th>
                          <th>Scan (WIB)</th>
                          <th>Pilih (WIB)</th>
                          <th>Simpan (WIB)</th>
                          <th>Durasi</th>
                          <th>Metode</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeRecords
                          .filter(r => r.action === 'VOTING')
                          .map((v, i) => (
                            <tr key={v.auditId || i}>
                              <td>{i + 1}</td>
                              <td style={{ color: '#0f0' }}>{v.timestampWib}</td>
                              <td>
                                {v.namaKandidatList && v.namaKandidatList.length > 0 
                                  ? `No ${v.noUrutList ? v.noUrutList.join(', ') : '-'}: ${v.namaKandidatList.join(', ')}`
                                  : '(Tidak Memilih)'}
                              </td>
                              <td>
                                <span className={`status-badge ${v.idStatus === 1 ? 'sah' : 'tidak-sah'}`}>
                                  {v.idStatus === 1 ? 'SAH' : 'TIDAK SAH'}
                                </span>
                              </td>
                              <td>{v.waktuScanWib}</td>
                              <td>{v.waktuPilihWib}</td>
                              <td>{v.waktuSimpanWib}</td>
                              <td>{v.durasiBilikDetik}s</td>
                              <td>{v.votingMethod || '-'}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* TAB 3: LOGS TABLE */}
                {activeTab === 'LOGS' && (
                  <div className="terminal-body data-table-container">
                    <table className="cyber-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Waktu (WIB)</th>
                          <th>Aksi / Event</th>
                          <th>Pesan Log / Keterangan</th>
                          <th>Bilik / TPS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeRecords
                          .filter(r => r.action !== 'VOTING')
                          .map((l, i) => (
                            <tr key={l.auditId || i}>
                              <td>{i + 1}</td>
                              <td style={{ color: '#0f0' }}>{l.timestampWib}</td>
                              <td style={{ color: '#ffaa00', fontWeight: 'bold' }}>{l.action}</td>
                              <td>{l.message || '-'}</td>
                              <td>TPS {l.tpsNo || auditSummary.deviceInfo.tpsNo} / Bilik {l.bilikNo || auditSummary.deviceInfo.bilikNo}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* TAB 4: RAW JSON */}
                {activeTab === 'RAW' && (
                  <div className="terminal-body">
                    <pre className="typewriter">
                      {JSON.stringify(activeRecords.map(r => r._raw || r), null, 2)}
                    </pre>
                  </div>
                )}

              </div>
            </>
          )}

        </div>
      )}

    </div>
  )
}

export default App
