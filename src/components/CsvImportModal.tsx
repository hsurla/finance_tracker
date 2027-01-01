"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Sparkles,
  Upload,
} from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import { useFinance } from "@/context/FinanceContext";
import {
  buildImportPreview,
  detectBankPreset,
  detectHeaderRowIndex,
  inferColumnMapping,
  parseRawCsv,
  SAMPLE_HDFC_CSV,
  type BankPresetId,
  type CsvColumnMapping,
  type ParsedCsvRow,
} from "@/lib/csv-import";
import { formatINR, formatShortDate } from "@/lib/format";

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported?: (count: number) => void;
}

export function CsvImportModal({ open, onClose, onImported }: CsvImportModalProps) {
  const { accounts, categories, transactions, addTransactionsBulk } = useFinance();
  const baseId = useId();

  const activeAccounts = useMemo(() => accounts.filter((a) => !a.is_archived), [accounts]);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fileName, setFileName] = useState<string>("");
  const [preset, setPreset] = useState<BankPresetId>("auto");
  const [accountId, setAccountId] = useState<string>("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [dataRows, setDataRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<CsvColumnMapping>({
    dateCol: 0,
    descriptionCol: 1,
    debitCol: -1,
    creditCol: -1,
    amountCol: -1,
  });
  const [previewRows, setPreviewRows] = useState<ParsedCsvRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError(null);
    setFileName("");
    setHeaders([]);
    setDataRows([]);
    setPreviewRows([]);
    setAccountId(activeAccounts[0]?.id ?? "");
  }, [open, activeAccounts]);

  function loadCsvContent(text: string, label: string) {
    setError(null);
    const raw = parseRawCsv(text);
    if (raw.length < 2) {
      setError("Could not find enough rows in this CSV file. Make sure it includes headers and transactions.");
      return;
    }
    const headerIdx = detectHeaderRowIndex(raw);
    const detectedHeaders = raw[headerIdx];
    const rows = raw.slice(headerIdx + 1);
    const detectedPreset = preset === "auto" ? detectBankPreset(detectedHeaders) : preset;
    const inferred = inferColumnMapping(detectedHeaders, detectedPreset);

    setFileName(label);
    setHeaders(detectedHeaders);
    setDataRows(rows);
    setMapping(inferred);
    setStep(2);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      loadCsvContent(String(reader.result ?? ""), file.name);
    };
    reader.onerror = () => setError("Unable to read selected file.");
    reader.readAsText(file);
  }

  function handleProceedToReview() {
    setError(null);
    if (!accountId) {
      setError("Please select a target account.");
      return;
    }
    if (mapping.amountCol < 0 && mapping.debitCol < 0 && mapping.creditCol < 0) {
      setError("Please map either Debit/Credit columns or a single Amount column.");
      return;
    }
    const built = buildImportPreview(dataRows, mapping, accountId, transactions, categories);
    if (built.length === 0) {
      setError("No valid dated transactions could be parsed with this column mapping. Adjust columns and try again.");
      return;
    }
    setPreviewRows(built);
    setStep(3);
  }

  const selectedCount = useMemo(
    () => previewRows.filter((r) => r.selected).length,
    [previewRows]
  );
  const duplicateCount = useMemo(
    () => previewRows.filter((r) => r.isDuplicate).length,
    [previewRows]
  );

  async function handleConfirmImport() {
    const chosen = previewRows.filter((r) => r.selected);
    if (chosen.length === 0) {
      setError("Select at least one row to import.");
      return;
    }
    setImporting(true);
    setError(null);
    try {
      const inserted = await addTransactionsBulk(
        chosen.map((r) => ({
          account_id: accountId,
          transfer_to_account_id: null,
          category_id: r.category_id,
          type: r.type,
          amount: r.amount,
          occurred_on: r.occurred_on,
          merchant: r.merchant,
          notes: r.notes,
          payment_method: r.payment_method,
        }))
      );
      onImported?.(inserted);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to import transactions.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Bulk CSV Bank Statement Importer"
      subtitle="Import HDFC, ICICI, SBI, or custom bank CSVs with auto-categorization and duplicate protection."
      maxWidthClass="!w-[min(96vw,840px)]"
    >
      {/* Progress Steps */}
      <nav aria-label="Import progress" className="mb-5">
        <ol className="grid grid-cols-3 gap-2 text-xs">
          {[
            { num: 1, label: "1. Upload CSV" },
            { num: 2, label: "2. Map Columns" },
            { num: 3, label: "3. Review & Import" },
          ].map((s) => {
            const active = step === s.num;
            const done = step > s.num;
            return (
              <li
                key={s.num}
                aria-current={active ? "step" : undefined}
                className="px-3 py-2 rounded-xl border font-semibold text-center"
                style={{
                  backgroundColor: active
                    ? "var(--brand-emerald)"
                    : done
                    ? "var(--brand-emerald-soft)"
                    : "var(--bg-surface-elevated)",
                  borderColor:
                    active || done ? "var(--brand-emerald)" : "var(--border-subtle)",
                  color: active
                    ? "#FFFFFF"
                    : done
                    ? "var(--brand-emerald)"
                    : "var(--ink-muted)",
                }}
              >
                {s.label}
              </li>
            );
          })}
        </ol>
      </nav>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl px-3.5 py-2.5 text-sm"
          style={{
            backgroundColor: "var(--status-expense-soft)",
            color: "var(--status-expense)",
          }}
        >
          {error}
        </div>
      )}

      {/* STEP 1: Upload & Bank Preset */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-acc`} className="text-sm font-medium">
                Target Account <span aria-hidden="true">*</span>
              </label>
              <select
                id={`${baseId}-acc`}
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-preset`} className="text-sm font-medium">
                Bank Statement Format
              </label>
              <select
                id={`${baseId}-preset`}
                value={preset}
                onChange={(e) => setPreset(e.target.value as BankPresetId)}
              >
                <option value="auto">Auto-Detect (HDFC / ICICI / SBI / Generic)</option>
                <option value="hdfc">HDFC Bank Statement CSV</option>
                <option value="icici">ICICI Bank Statement CSV</option>
                <option value="sbi">SBI Statement CSV</option>
                <option value="generic">Generic CSV (Signed Amount or Debit/Credit)</option>
              </select>
            </div>
          </div>

          <div
            className="rounded-2xl border-2 border-dashed p-7 text-center"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--bg-surface-elevated)",
            }}
          >
            <Upload className="w-7 h-7 mx-auto mb-2.5" style={{ color: "var(--brand-emerald)" }} />
            <p className="text-sm font-semibold">Choose a bank or credit card CSV file</p>
            <p className="text-xs mt-1 mb-4" style={{ color: "var(--ink-secondary)" }}>
              Supports DD/MM/YYYY, DD-MMM-YYYY, and YYYY-MM-DD Indian statement formats.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <label
                htmlFor={`${baseId}-file`}
                className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--brand-emerald)" }}
              >
                <FileSpreadsheet className="w-4 h-4" />
                Select CSV File
              </label>
              <input
                id={`${baseId}-file`}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="visually-hidden"
              />
              <button
                type="button"
                onClick={() => loadCsvContent(SAMPLE_HDFC_CSV, "sample-hdfc-statement.csv")}
                className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--bg-surface)",
                }}
              >
                <Sparkles className="w-4 h-4" style={{ color: "var(--accent-gold)" }} />
                Load Sample HDFC CSV
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Column Mapping */}
      {step === 2 && (
        <div className="space-y-4">
          <div
            className="rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 border"
            style={{
              backgroundColor: "var(--bg-surface-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <span>
              Loaded <strong>{fileName}</strong> — detected <strong>{headers.length}</strong> columns
              and <strong>{dataRows.length}</strong> rows.
            </span>
            <span className="font-semibold" style={{ color: "var(--brand-emerald)" }}>
              Auto-mapped
            </span>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-cdate`} className="text-sm font-medium">
                Date Column <span aria-hidden="true">*</span>
              </label>
              <select
                id={`${baseId}-cdate`}
                value={mapping.dateCol}
                onChange={(e) => setMapping((m) => ({ ...m, dateCol: Number(e.target.value) }))}
              >
                {headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Column ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-cdesc`} className="text-sm font-medium">
                Description / Narration Column <span aria-hidden="true">*</span>
              </label>
              <select
                id={`${baseId}-cdesc`}
                value={mapping.descriptionCol}
                onChange={(e) =>
                  setMapping((m) => ({ ...m, descriptionCol: Number(e.target.value) }))
                }
              >
                {headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Column ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-cdebit`} className="text-sm font-medium">
                Debit / Withdrawal Column
              </label>
              <select
                id={`${baseId}-cdebit`}
                value={mapping.debitCol}
                onChange={(e) =>
                  setMapping((m) => ({
                    ...m,
                    debitCol: Number(e.target.value),
                    amountCol: Number(e.target.value) >= 0 ? -1 : m.amountCol,
                  }))
                }
              >
                <option value={-1}>— Not used —</option>
                {headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Column ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-ccredit`} className="text-sm font-medium">
                Credit / Deposit Column
              </label>
              <select
                id={`${baseId}-ccredit`}
                value={mapping.creditCol}
                onChange={(e) =>
                  setMapping((m) => ({
                    ...m,
                    creditCol: Number(e.target.value),
                    amountCol: Number(e.target.value) >= 0 ? -1 : m.amountCol,
                  }))
                }
              >
                <option value={-1}>— Not used —</option>
                {headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Column ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor={`${baseId}-camt`} className="text-sm font-medium">
                Or Single Signed Amount Column (negative = expense, positive = income)
              </label>
              <select
                id={`${baseId}-camt`}
                value={mapping.amountCol}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMapping((m) => ({
                    ...m,
                    amountCol: val,
                    debitCol: val >= 0 ? -1 : m.debitCol,
                    creditCol: val >= 0 ? -1 : m.creditCol,
                  }));
                }}
              >
                <option value={-1}>— Using separate Debit / Credit columns —</option>
                {headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Column ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <button
              type="button"
              onClick={handleProceedToReview}
              className="inline-flex items-center gap-1.5 px-5 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--brand-emerald)" }}
            >
              Preview &amp; Check Duplicates
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Review, Auto-Categorize & Deduplicate */}
      {step === 3 && (
        <div className="space-y-4">
          <div
            className="rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 border"
            style={{
              backgroundColor: "var(--bg-surface-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1 font-semibold" style={{ color: "var(--status-income)" }}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                {selectedCount} selected to import
              </span>
              {duplicateCount > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold" style={{ color: "var(--accent-gold)" }}>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {duplicateCount} duplicate{duplicateCount > 1 ? "s" : ""} auto-skipped
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                setPreviewRows((rows) =>
                  rows.map((r) => ({ ...r, selected: selectedCount < rows.length }))
                )
              }
              className="font-semibold underline cursor-pointer"
              style={{ color: "var(--brand-emerald)" }}
            >
              {selectedCount < previewRows.length ? "Select all" : "Deselect all"}
            </button>
          </div>

          <div
            className="max-h-[340px] overflow-auto rounded-xl border"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <table className="w-full text-xs border-collapse">
              <thead style={{ backgroundColor: "var(--bg-muted)" }}>
                <tr>
                  <th className="p-2.5 text-left w-8">Use</th>
                  <th className="p-2.5 text-left">Date</th>
                  <th className="p-2.5 text-left">Merchant</th>
                  <th className="p-2.5 text-left">Category</th>
                  <th className="p-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {previewRows.map((row) => {
                  const catOptions = categories.filter((c) => c.type === row.type);
                  return (
                    <tr
                      key={row.rowIndex}
                      style={{
                        opacity: row.selected ? 1 : 0.55,
                        backgroundColor: row.isDuplicate
                          ? "var(--accent-gold-soft)"
                          : "transparent",
                      }}
                    >
                      <td className="p-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Import ${row.merchant}`}
                          checked={row.selected}
                          onChange={(e) =>
                            setPreviewRows((prev) =>
                              prev.map((r) =>
                                r.rowIndex === row.rowIndex
                                  ? { ...r, selected: e.target.checked }
                                  : r
                              )
                            )
                          }
                          className="w-4 h-4 min-h-0 cursor-pointer"
                        />
                      </td>
                      <td className="p-2.5 font-num whitespace-nowrap">
                        {formatShortDate(row.occurred_on)}
                      </td>
                      <td className="p-2.5">
                        <p className="font-semibold truncate max-w-[220px]">{row.merchant}</p>
                        {row.isDuplicate && (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-semibold"
                            style={{ color: "var(--accent-gold)" }}
                          >
                            <AlertTriangle className="w-3 h-3" />
                            {row.duplicateReason}
                          </span>
                        )}
                      </td>
                      <td className="p-2.5">
                        <select
                          aria-label={`Category for ${row.merchant}`}
                          value={row.category_id ?? ""}
                          onChange={(e) =>
                            setPreviewRows((prev) =>
                              prev.map((r) =>
                                r.rowIndex === row.rowIndex
                                  ? { ...r, category_id: e.target.value || null }
                                  : r
                              )
                            )
                          }
                          className="!min-h-[32px] !py-1 !px-2 !text-xs !rounded-lg max-w-[160px]"
                        >
                          {catOptions.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td
                        className="p-2.5 text-right font-num font-semibold whitespace-nowrap"
                        style={{
                          color:
                            row.type === "income"
                              ? "var(--status-income)"
                              : "var(--ink-primary)",
                        }}
                      >
                        {row.type === "income" ? "+" : "−"}
                        {formatINR(row.amount, true)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <ArrowLeft className="w-4 h-4" />
              Adjust Columns
            </button>
            <button
              type="button"
              disabled={importing || selectedCount === 0}
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 px-5 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-emerald)" }}
            >
              {importing ? "Importing…" : `Import ${selectedCount} Entries`}
            </button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
