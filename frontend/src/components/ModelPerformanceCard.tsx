import React from 'react';
import { BarChart3 } from 'lucide-react';
import { ModelPerformance } from '../types';

interface Props {
  modelPerformance?: ModelPerformance;
}

const METRICS: Array<{
  key: keyof Pick<ModelPerformance, 'accuracy' | 'precision' | 'recall' | 'f1_score' | 'mae' | 'rmse' | 'roc_auc' | 'feature_drift_psi'>;
  label: string;
}> = [
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'precision', label: 'Precision' },
  { key: 'recall', label: 'Recall' },
  { key: 'f1_score', label: 'F1 score' },
  { key: 'mae', label: 'MAE' },
  { key: 'rmse', label: 'RMSE' },
  { key: 'roc_auc', label: 'ROC-AUC' },
  { key: 'feature_drift_psi', label: 'Feature drift (PSI)' },
];

export const ModelPerformanceCard: React.FC<Props> = ({ modelPerformance }) => {
  const hasMeasuredMetrics = METRICS.some(
    ({ key }) => modelPerformance?.[key] != null,
  );

  return (
    <div className="glass-card rounded-3xl p-6 flex flex-col gap-5 border-slate-800 bg-slate-900/40">
      <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
        <div className="p-2.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
          <BarChart3 className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-100">Model Performance</h3>
          <p className="text-xs text-slate-400">
            Model source: {modelPerformance?.model_source || 'synthetic_benchmark'} · experimental
          </p>
        </div>
      </div>

      {hasMeasuredMetrics ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {METRICS.map(({ key, label }) => {
            const value = modelPerformance?.[key];
            return (
              <div key={key} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5 flex flex-col gap-1">
                <span className="text-slate-400">{label}</span>
                <span className="text-lg font-extrabold font-mono text-cyan-400">
                  {value == null ? '—' : key === 'accuracy' || key === 'precision' || key === 'recall' ? `${(value * 100).toFixed(1)}%` : value}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          {modelPerformance?.measurement_reason || 'Not measured: model trained on synthetic data.'}
        </p>
      )}

      <p className="text-xs text-slate-400">
        Trained on generated benchmark data; not calibrated to real repositories.
      </p>
    </div>
  );
};
