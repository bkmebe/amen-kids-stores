import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckSquare, Square, Trash2 } from 'lucide-react';
import { Product } from '../../types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { formatCurrency, formatDate } from '../../lib/utils';

export interface DuplicateGroup {
  key: string;
  name: string;
  category: string;
  size?: string;
  items: Product[];
  recommendedKeepId: string;
}

const normalize = (val?: string | null): string =>
  (val || '').trim().toLowerCase().replace(/\s+/g, ' ');

export const getProductDuplicateKey = (
  p: Pick<Product, 'name' | 'category' | 'size'>
): string => `${normalize(p.name)}||${normalize(p.category)}||${normalize(p.size)}`;

/**
 * Groups inventory products that share the same normalized name, category, and size.
 */
export function findDuplicateGroups(products: Product[]): {
  groups: DuplicateGroup[];
  duplicateIds: Set<string>;
  extraCount: number;
} {
  const map = new Map<string, Product[]>();

  for (const product of products) {
    const key = getProductDuplicateKey(product);
    const list = map.get(key);
    if (list) {
      list.push(product);
    } else {
      map.set(key, [product]);
    }
  }

  const groups: DuplicateGroup[] = [];
  const duplicateIds = new Set<string>();
  let extraCount = 0;

  for (const [key, items] of map.entries()) {
    if (items.length <= 1) continue;

    // Sort so the best record to keep is first: highest stock, then oldest created_at
    const sorted = [...items].sort((a, b) => {
      if (b.quantity !== a.quantity) return b.quantity - a.quantity;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });

    const recommendedKeepId = sorted[0].id;
    sorted.forEach((p) => duplicateIds.add(p.id));
    extraCount += sorted.length - 1;

    groups.push({
      key,
      name: sorted[0].name,
      category: sorted[0].category,
      size: sorted[0].size,
      items: sorted,
      recommendedKeepId,
    });
  }

  groups.sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name));

  return { groups, duplicateIds, extraCount };
}

interface DuplicatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  groups: DuplicateGroup[];
  onBulkDelete: (ids: string[]) => void;
  loading: boolean;
}

export const DuplicatesModal: React.FC<DuplicatesModalProps> = ({
  isOpen,
  onClose,
  groups,
  onBulkDelete,
  loading,
}) => {
  const { t } = useTranslation();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const selectAllExtras = () => {
    const next = new Set<string>();
    for (const group of groups) {
      for (const item of group.items) {
        if (item.id !== group.recommendedKeepId) {
          next.add(item.id);
        }
      }
    }
    setSelectedIds(next);
  };

  useEffect(() => {
    if (isOpen) {
      selectAllExtras();
    }
  }, [isOpen, groups]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('manageDuplicates')} size="lg">
      {groups.length === 0 ? (
        <div className="text-center py-8 space-y-3">
          <p className="text-indigo-700 font-medium">{t('noDuplicates')}</p>
          <Button variant="secondary" onClick={onClose}>
            {t('close')}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-indigo-600">{t('duplicateManagerDesc')}</p>

          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-indigo-100">
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={selectAllExtras}>
                {t('selectAllExtras')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedIds(new Set())}
              >
                {t('clearSelection')}
              </Button>
            </div>
            <span className="text-xs font-semibold text-indigo-700">
              {selectedIds.size} selected
            </span>
          </div>

          <div className="max-h-[52vh] overflow-y-auto space-y-3 pr-1">
            {groups.map((group) => {
              const allGroupSelected = group.items.every((item) => selectedIds.has(item.id));
              return (
                <div
                  key={group.key}
                  className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-indigo-950">{group.name}</span>
                      <Badge variant="primary">{group.category}</Badge>
                      {group.size && (
                        <span className="text-xs font-mono text-indigo-600 bg-white px-2 py-0.5 rounded border border-indigo-100">
                          {t('size')}: {group.size}
                        </span>
                      )}
                    </div>
                    <Badge variant="warning">{group.items.length} items</Badge>
                  </div>

                  <div className="space-y-1.5">
                    {group.items.map((item) => {
                      const checked = selectedIds.has(item.id);
                      const isKeep = item.id === group.recommendedKeepId;
                      return (
                        <label
                          key={item.id}
                          className={`flex items-center justify-between gap-3 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                            checked
                              ? 'bg-red-50/80 border-red-200'
                              : 'bg-white border-indigo-100 hover:bg-indigo-50/50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={checked}
                              onChange={() => toggleId(item.id)}
                            />
                            {checked ? (
                              <CheckSquare size={18} className="text-red-500 flex-shrink-0" />
                            ) : (
                              <Square size={18} className="text-indigo-300 flex-shrink-0" />
                            )}
                            <div className="flex flex-wrap items-center gap-2 text-xs text-indigo-700">
                              <span className="font-bold">
                                {t('quantity')}: {item.quantity}
                              </span>
                              <span>•</span>
                              <span>{formatCurrency(item.selling_price)}</span>
                              <span className="text-indigo-400">
                                ({t('cost')}: {formatCurrency(item.cost_price)})
                              </span>
                              {item.supplier && (
                                <>
                                  <span>•</span>
                                  <span className="text-indigo-500">{item.supplier}</span>
                                </>
                              )}
                              <span>•</span>
                              <span className="text-indigo-400">{formatDate(item.created_at)}</span>
                            </div>
                          </div>

                          <div className="flex-shrink-0">
                            {isKeep && !checked && (
                              <Badge variant="success">{t('recommendedKeep')}</Badge>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {allGroupSelected && (
                    <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      <AlertTriangle size={14} className="flex-shrink-0" />
                      <span>All copies of this product are selected for deletion.</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} className="flex-1">
              {t('cancel')}
            </Button>
            <Button
              type="button"
              variant="danger"
              icon={<Trash2 size={16} />}
              loading={loading}
              disabled={selectedIds.size === 0}
              onClick={() => onBulkDelete(Array.from(selectedIds))}
              className="flex-1"
            >
              {t('deleteDuplicates')} ({selectedIds.size})
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
