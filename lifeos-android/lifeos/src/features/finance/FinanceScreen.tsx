import React, { useMemo, useState } from 'react';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import {
  formatMoney,
  getLocalDateStr,
  getMonthKey,
  sanitizeCsvCell,
} from '../../core/utils/dateAndMoney';
import { CurrencyCode } from '../../core/types/lifeos';

export const FinanceScreen: React.FC = () => {
  const {
    data,
    addTransaction,
    deleteTransaction,
    importTransactionsCsv,
    upsertBudget,
    addSavingsGoal,
    contributeSavings,
    deleteSavingsGoal,
    addSubscription,
    toggleSubscription,
    deleteSubscription,
  } = useLifeOS();

  const lang = data.settings.language;
  const tz = data.settings.timezone || 'Asia/Dhaka';
  const t = useTranslation(lang);
  const todayDate = getLocalDateStr(tz);

  const [currency, setCurrency] = useState<CurrencyCode>(data.settings.defaultCurrency);
  const [monthKey, setMonthKey] = useState(getMonthKey(todayDate));
  const [tab, setTab] = useState<'ledger' | 'budgets' | 'savings' | 'subscriptions'>('ledger');

  // Transaction form
  const [txKind, setTxKind] = useState<'income' | 'expense'>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Food & Dining');
  const [txDate, setTxDate] = useState(todayDate);
  const [txNote, setTxNote] = useState('');
  const [txRecurring, setTxRecurring] = useState(false);

  // Budget form
  const [budCat, setBudCat] = useState('Food & Dining');
  const [budLimit, setBudLimit] = useState('');

  // Savings form
  const [savTitle, setSavTitle] = useState('');
  const [savTarget, setSavTarget] = useState('');

  // Subscription form
  const [subName, setSubName] = useState('');
  const [subAmount, setSubAmount] = useState('');
  const [subCycle, setSubCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [subDate, setSubDate] = useState(todayDate);

  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);

  const monthTx = useMemo(
    () =>
      data.transactions.filter(
        (x) => !x.deletedAt && x.occurredDate.startsWith(monthKey) && x.currency === currency
      ),
    [data.transactions, monthKey, currency]
  );

  const incomeMinor = monthTx.filter((x) => x.kind === 'income').reduce((s, x) => s + x.amountMinor, 0);
  const expenseMinor = monthTx.filter((x) => x.kind === 'expense').reduce((s, x) => s + x.amountMinor, 0);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    monthTx
      .filter((x) => x.kind === 'expense')
      .forEach((x) => map.set(x.categoryName, (map.get(x.categoryName) || 0) + x.amountMinor));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [monthTx]);

  const exportCsv = () => {
    const header = ['date', 'kind', 'category', 'amount', 'currency', 'note'].join(',');
    const rows = data.transactions
      .filter((x) => !x.deletedAt)
      .map((x) =>
        [
          sanitizeCsvCell(x.occurredDate),
          sanitizeCsvCell(x.kind),
          sanitizeCsvCell(x.categoryName),
          sanitizeCsvCell((x.amountMinor / 100).toFixed(2)),
          sanitizeCsvCell(x.currency),
          sanitizeCsvCell(x.note),
        ].join(',')
      );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeos-finance-${monthKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    const count = importTransactionsCsv(text);
    setCsvFeedback(`Imported ${count} transaction(s) from CSV.`);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('finance')}</h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Manual ledger, budgets, savings, subscriptions, and CSV import/export
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-3 py-2 text-xs"
          />
          <div className="flex rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-1">
            {(['BDT', 'USD'] as CurrencyCode[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCurrency(c)}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold ${
                  currency === c ? 'bg-[#7C5CFC] text-white' : 'text-[#64748B]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-3 py-2 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV Export</span>
          </button>
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-3 py-2 text-xs font-medium">
            <Upload className="h-3.5 w-3.5" />
            <span>CSV Import</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportCsv} />
          </label>
        </div>
      </div>

      {csvFeedback && <p className="text-xs text-emerald-500">{csvFeedback}</p>}

      {/* Monthly KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('income')} ({monthKey})</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-emerald-500">
            {formatMoney(incomeMinor, currency, lang)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('expense')} ({monthKey})</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-rose-500">
            {formatMoney(expenseMinor, currency, lang)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('balance')}</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold">
            {formatMoney(incomeMinor - expenseMinor, currency, lang)}
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-1 w-fit">
        {(['ledger', 'budgets', 'savings', 'subscriptions'] as const).map((tb) => (
          <button
            key={tb}
            type="button"
            onClick={() => setTab(tb)}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium capitalize ${
              tab === tb ? 'bg-[#7C5CFC] text-white' : 'text-[#64748B]'
            }`}
          >
            {tb}
          </button>
        ))}
      </div>

      {tab === 'ledger' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            {/* Add Transaction */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const amt = parseFloat(txAmount);
                if (!Number.isFinite(amt) || amt <= 0) return;
                addTransaction({
                  kind: txKind,
                  categoryName: txCategory,
                  amountMajor: amt,
                  currency,
                  occurredDate: txDate,
                  note: txNote,
                  isRecurring: txRecurring,
                });
                setTxAmount('');
                setTxNote('');
              }}
              className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 sm:grid-cols-6"
            >
              <select
                value={txKind}
                onChange={(e) => setTxKind(e.target.value as 'income' | 'expense')}
                className="sm:col-span-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
              <input
                type="number"
                step="0.01"
                required
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder={`Amount (${currency})`}
                className="font-mono-tabular sm:col-span-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              />
              <input
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="font-mono-tabular sm:col-span-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value)}
                placeholder="Category"
                className="sm:col-span-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={txNote}
                onChange={(e) => setTxNote(e.target.value)}
                placeholder="Note"
                className="sm:col-span-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="sm:col-span-2 min-h-[42px] rounded-xl bg-[#7C5CFC] text-sm font-semibold text-white hover:bg-[#6D4AFF]"
              >
                Record Entry
              </button>
              <label className="sm:col-span-6 flex items-center gap-2 text-xs text-[#64748B]">
                <input type="checkbox" checked={txRecurring} onChange={(e) => setTxRecurring(e.target.checked)} />
                <span>Mark as recurring monthly item</span>
              </label>
            </form>

            {/* Transactions Table */}
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827]">
              {monthTx.length === 0 ? (
                <p className="p-6 text-center text-sm text-[#64748B]">No {currency} entries in {monthKey}.</p>
              ) : (
                <ul className="divide-y divide-[#E2E8F0] dark:divide-[#243047]">
                  {monthTx.map((tx) => (
                    <li key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {tx.categoryName} {tx.note ? `— ${tx.note}` : ''}
                        </p>
                        <p className="font-mono-tabular text-xs text-[#64748B]">
                          {tx.occurredDate} · {tx.kind}
                          {tx.isRecurring ? ' · Recurring' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`font-mono-tabular text-sm font-semibold ${
                            tx.kind === 'income' ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {tx.kind === 'income' ? '+' : '-'}
                          {formatMoney(tx.amountMinor, tx.currency, lang)}
                        </span>
                        <button type="button" onClick={() => deleteTransaction(tx.id)} className="text-[#64748B] hover:text-rose-500">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Category Expense Chart */}
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-4">
            <h3 className="text-sm font-semibold">Expense Breakdown ({currency})</h3>
            {categoryBreakdown.length === 0 ? (
              <p className="text-xs text-[#64748B]">Record expenses to view category distribution.</p>
            ) : (
              <div className="space-y-3">
                {categoryBreakdown.map(([cat, amt]) => {
                  const pct = expenseMinor > 0 ? Math.round((amt / expenseMinor) * 100) : 0;
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="truncate font-medium">{cat}</span>
                        <span className="font-mono-tabular text-[#64748B]">
                          {formatMoney(amt, currency, lang)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#172033]">
                        <div className="h-full rounded-full bg-[#7C5CFC]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'budgets' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const lim = parseFloat(budLimit);
              if (!budCat.trim() || !Number.isFinite(lim) || lim <= 0) return;
              upsertBudget(budCat.trim(), monthKey, lim, currency);
              setBudLimit('');
            }}
            className="flex flex-wrap gap-3 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5"
          >
            <input
              type="text"
              value={budCat}
              onChange={(e) => setBudCat(e.target.value)}
              placeholder="Category"
              className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.01"
              value={budLimit}
              onChange={(e) => setBudLimit(e.target.value)}
              placeholder={`Monthly limit (${currency})`}
              className="font-mono-tabular w-44 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <button type="submit" className="min-h-[42px] rounded-xl bg-[#7C5CFC] px-4 text-sm font-semibold text-white">
              Set Budget
            </button>
          </form>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.budgets
              .filter((b) => !b.deletedAt && b.monthKey === monthKey && b.currency === currency)
              .map((b) => {
                const spent = monthTx
                  .filter((x) => x.kind === 'expense' && x.categoryName === b.categoryName)
                  .reduce((s, x) => s + x.amountMinor, 0);
                const pct = Math.min(100, Math.round((spent / Math.max(1, b.limitMinor)) * 100));
                return (
                  <div key={b.id} className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-2">
                    <div className="flex justify-between text-sm font-medium">
                      <span>{b.categoryName}</span>
                      <span className="font-mono-tabular">
                        {formatMoney(spent, currency, lang)} / {formatMoney(b.limitMinor, currency, lang)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#172033]">
                      <div
                        className={`h-full rounded-full ${spent > b.limitMinor ? 'bg-rose-500' : 'bg-[#7C5CFC]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {tab === 'savings' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const tgt = parseFloat(savTarget);
              if (!savTitle.trim() || !Number.isFinite(tgt) || tgt <= 0) return;
              addSavingsGoal({ title: savTitle.trim(), targetMajor: tgt, savedMajor: 0, currency });
              setSavTitle('');
              setSavTarget('');
            }}
            className="flex flex-wrap gap-3 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5"
          >
            <input
              type="text"
              value={savTitle}
              onChange={(e) => setSavTitle(e.target.value)}
              placeholder="Savings goal (e.g., Emergency Fund)"
              className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.01"
              value={savTarget}
              onChange={(e) => setSavTarget(e.target.value)}
              placeholder={`Target (${currency})`}
              className="font-mono-tabular w-44 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <button type="submit" className="min-h-[42px] rounded-xl bg-[#7C5CFC] px-4 text-sm font-semibold text-white">
              Add Savings Goal
            </button>
          </form>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.savings_goals
              .filter((s) => !s.deletedAt)
              .map((sg) => {
                const pct = Math.min(100, Math.round((sg.savedMinor / Math.max(1, sg.targetMinor)) * 100));
                return (
                  <div key={sg.id} className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">{sg.title}</h3>
                      <button type="button" onClick={() => deleteSavingsGoal(sg.id)} className="text-[#64748B] hover:text-rose-500">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="font-mono-tabular text-xs text-[#64748B]">
                      {formatMoney(sg.savedMinor, sg.currency, lang)} / {formatMoney(sg.targetMinor, sg.currency, lang)} ({pct}%)
                    </p>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#172033]">
                      <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex gap-2">
                      {[100, 500, 1000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => contributeSavings(sg.id, amt)}
                          className="rounded-lg border border-[#E2E8F0] dark:border-[#243047] px-2.5 py-1 text-xs font-medium hover:border-[#7C5CFC]"
                        >
                          +{sg.currency === 'BDT' ? `৳${amt}` : `$${amt}`}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {tab === 'subscriptions' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = parseFloat(subAmount);
              if (!subName.trim() || !Number.isFinite(amt) || amt <= 0) return;
              addSubscription({
                name: subName.trim(),
                amountMajor: amt,
                currency,
                billingCycle: subCycle,
                nextBillingDate: subDate,
              });
              setSubName('');
              setSubAmount('');
            }}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 sm:grid-cols-5"
          >
            <input
              type="text"
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="Subscription (e.g., iCloud, Coursera)"
              className="sm:col-span-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.01"
              value={subAmount}
              onChange={(e) => setSubAmount(e.target.value)}
              placeholder={`Cost (${currency})`}
              className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <select
              value={subCycle}
              onChange={(e) => setSubCycle(e.target.value as 'monthly' | 'yearly')}
              className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            >
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
            <button type="submit" className="min-h-[42px] rounded-xl bg-[#7C5CFC] px-4 text-sm font-semibold text-white">
              <Plus className="mr-1 inline h-4 w-4" />
              Add
            </button>
          </form>

          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827]">
            <ul className="divide-y divide-[#E2E8F0] dark:divide-[#243047]">
              {data.subscriptions
                .filter((s) => !s.deletedAt)
                .map((sub) => (
                  <li key={sub.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium">{sub.name}</p>
                      <p className="font-mono-tabular text-xs text-[#64748B]">
                        {sub.billingCycle} · Next billing {sub.nextBillingDate} · {sub.active ? 'Active' : 'Paused'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-tabular text-sm font-semibold">
                        {formatMoney(sub.amountMinor, sub.currency, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleSubscription(sub.id)}
                        className="rounded-lg border border-[#E2E8F0] dark:border-[#243047] px-2.5 py-1 text-xs"
                      >
                        {sub.active ? 'Pause' : 'Resume'}
                      </button>
                      <button type="button" onClick={() => deleteSubscription(sub.id)} className="text-[#64748B] hover:text-rose-500">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
