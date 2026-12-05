import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Trash2, Upload, X } from 'lucide-react';
import { DISH_PHOTO_PRESETS } from '../../data/seedData';
import type {
  CourseType,
  DishModifier,
  KitchenStation,
  MenuCategory,
  MenuItemRecord,
  RestaurantConfig,
} from '../../types';

interface AdminMenuCrudProps {
  restaurant: RestaurantConfig;
  menuItems: MenuItemRecord[];
  onSaveItem: (item: MenuItemRecord) => Promise<void>;
  onDeleteItem: (item: MenuItemRecord) => Promise<void>;
  onToggleAvailability: (item: MenuItemRecord) => Promise<void>;
}

const EMPTY_DRAFT: MenuItemRecord = {
  id: '',
  name: '',
  description: '',
  category: 'Mains',
  price: 249,
  station: 'grill',
  allergens: [],
  spiceLevel: 1,
  sizes: { S: -40, M: 0, L: 70 },
  promoBadge: '',
  imageUrl: DISH_PHOTO_PRESETS[0].url,
  available: true,
  isVeg: true,
  stockCount: -1,
  modifiers: [],
  course: 'main',
  translations: {},
};

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 480;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let quality = 0.72;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 95000 && quality > 0.3) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const AdminMenuCrud: React.FC<AdminMenuCrudProps> = ({
  restaurant,
  menuItems,
  onSaveItem,
  onDeleteItem,
  onToggleAvailability,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'All' | MenuCategory>('All');
  const [editingItem, setEditingItem] = useState<MenuItemRecord | null>(null);
  const [allergenInput, setAllergenInput] = useState('');
  const [newModLabel, setNewModLabel] = useState('');
  const [newModPrice, setNewModPrice] = useState(40);
  const [uploadError, setUploadError] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(
    () =>
      categoryFilter === 'All'
        ? menuItems
        : menuItems.filter((m) => m.category === categoryFilter),
    [menuItems, categoryFilter]
  );

  const lowStockCount = useMemo(
    () => menuItems.filter((m) => m.stockCount >= 0 && m.stockCount <= 6).length,
    [menuItems]
  );

  const openCreate = () => {
    setEditingItem({
      ...EMPTY_DRAFT,
      sizes: { ...EMPTY_DRAFT.sizes },
      modifiers: [],
      translations: {},
    });
    setAllergenInput('');
    setNewModLabel('');
    setNewModPrice(40);
    setUploadError('');
  };

  const openEdit = (item: MenuItemRecord) => {
    setEditingItem({
      ...item,
      sizes: { ...item.sizes },
      allergens: [...item.allergens],
      modifiers: item.modifiers.map((m) => ({ ...m })),
      translations: {
        hi: item.translations?.hi ? { ...item.translations.hi } : undefined,
        ne: item.translations?.ne ? { ...item.translations.ne } : undefined,
      },
    });
    setAllergenInput(item.allergens.join(', '));
    setNewModLabel('');
    setNewModPrice(40);
    setUploadError('');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingItem) return;
    setUploadError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      if (compressed.length > 115000) {
        setUploadError('Image is too large even after compression. Try a smaller photo.');
        return;
      }
      setEditingItem({ ...editingItem, imageUrl: compressed });
    } catch {
      setUploadError('Could not process that image file.');
    }
  };

  const handleAddModifier = () => {
    if (!editingItem || !newModLabel.trim()) return;
    const mod: DishModifier = {
      id: `mod-${Date.now().toString(36)}`,
      label: newModLabel.trim().slice(0, 40),
      price: Math.max(0, Math.round(newModPrice)),
    };
    setEditingItem({
      ...editingItem,
      modifiers: [...editingItem.modifiers, mod].slice(0, 10),
    });
    setNewModLabel('');
    setNewModPrice(40);
  };

  const handleRemoveModifier = (modId: string) => {
    if (!editingItem) return;
    setEditingItem({
      ...editingItem,
      modifiers: editingItem.modifiers.filter((m) => m.id !== modId),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.name.trim() || saving) return;
    setSaving(true);
    try {
      const parsedAllergens = allergenInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8);
      await onSaveItem({
        ...editingItem,
        allergens: parsedAllergens,
      });
      setEditingItem(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171514]">Menu &amp; Stock Manager</h1>
          <p className="text-sm text-[#67625D]">
            Manage dishes, custom photo uploads, daily portion inventory, add-ons, and Hindi/Nepali translations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {lowStockCount > 0 && (
            <span className="text-xs font-semibold text-[#B45309] bg-[#FEF3C7] border border-[#FCD34D] px-3 py-1.5 rounded-xl">
              {lowStockCount} low / out of stock
            </span>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            Add Dish
          </button>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {(['All', 'Starters', 'Mains', 'Desserts', 'Drinks'] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              categoryFilter === cat
                ? 'bg-[#171514] text-white'
                : 'bg-white border border-[#E6E1DA] text-[#57524D] hover:text-[#171514]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Menu Table */}
      <section className="bg-white border border-[#E6E1DA] rounded-2xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#E6E1DA] text-xs font-semibold text-[#67625D] bg-[#FAF9F7]">
              <th className="py-3 px-4">Dish</th>
              <th className="py-3 px-3">Category / Course</th>
              <th className="py-3 px-3">Station</th>
              <th className="py-3 px-3 text-right">Stock</th>
              <th className="py-3 px-3 text-right">Base (M)</th>
              <th className="py-3 px-3 text-center">Availability</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0ECE6] text-sm">
            {filtered.map((item) => {
              const isOut = !item.available || item.stockCount === 0;
              const isLow = item.stockCount > 0 && item.stockCount <= 6;
              return (
                <tr key={item.id} className="hover:bg-[#FAF9F7]">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={item.imageUrl || DISH_PHOTO_PRESETS[0].url}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-lg object-cover shrink-0 bg-[#EFECE7]"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#171514] truncate">{item.name}</p>
                        <p className="text-xs text-[#78716C] truncate max-w-xs">
                          {item.isVeg ? 'Veg' : 'Non-Veg'}
                          {item.modifiers.length > 0 ? ` · ${item.modifiers.length} add-ons` : ''}
                          {item.promoBadge ? ` · ${item.promoBadge}` : ''}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-[#57524D] whitespace-nowrap">
                    <span>{item.category}</span>
                    <span className="text-xs text-[#8B857E] capitalize ml-1.5">
                      ({item.course})
                    </span>
                  </td>
                  <td className="py-3 px-3 text-[#57524D] capitalize whitespace-nowrap">
                    {item.station}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {item.stockCount < 0 ? (
                      <span className="text-xs text-[#78716C]">Unlimited</span>
                    ) : (
                      <span
                        className={`text-xs font-bold ${
                          item.stockCount === 0
                            ? 'text-[#B91C1C]'
                            : isLow
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                        }`}
                      >
                        {item.stockCount} left
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#171514]">
                    {restaurant.currencySymbol}
                    {item.price}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => onToggleAvailability(item)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        !isOut
                          ? 'bg-[#E9F5EE] text-[#15803D] hover:bg-[#DCF0E4]'
                          : 'bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]'
                      }`}
                    >
                      {!isOut ? 'Available' : 'Sold out (86)'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="p-2 rounded-lg border border-[#E6E1DA] text-[#57524D] hover:text-[#171514] hover:border-[#CFC8BE]"
                        aria-label={`Edit ${item.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item)}
                        className="p-2 rounded-lg border border-[#E6E1DA] text-[#B91C1C] hover:bg-[#FEF2F2] hover:border-[#FECACA]"
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Add / Edit Dish Modal */}
      {editingItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-[#E6E1DA] rounded-2xl max-w-2xl w-full p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-3.5">
              <h2 className="text-lg font-bold text-[#171514]">
                {editingItem.id ? `Edit ${editingItem.name}` : 'Add New Menu Dish'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-lg text-[#67625D] hover:text-[#171514]"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#57524D]">Dish Name (EN)</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={editingItem.name}
                    onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#57524D]">
                    Base Price ({restaurant.currencySymbol})
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={50000}
                    value={editingItem.price}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#57524D]">Description (EN)</label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={editingItem.description}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, description: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)] resize-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#57524D]">Category</label>
                  <select
                    value={editingItem.category}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        category: e.target.value as MenuCategory,
                      })
                    }
                    className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
                  >
                    <option value="Starters">Starters</option>
                    <option value="Mains">Mains</option>
                    <option value="Desserts">Desserts</option>
                    <option value="Drinks">Drinks</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#57524D]">Course</label>
                  <select
                    value={editingItem.course}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        course: e.target.value as CourseType,
                      })
                    }
                    className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
                  >
                    <option value="starter">Starter (C1)</option>
                    <option value="main">Main (C2)</option>
                    <option value="dessert">Dessert</option>
                    <option value="drink">Drink</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#57524D]">KDS Station</label>
                  <select
                    value={editingItem.station}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        station: e.target.value as KitchenStation,
                      })
                    }
                    className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
                  >
                    <option value="grill">Grill</option>
                    <option value="fry">Fry</option>
                    <option value="bar">Bar</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#57524D]">
                    Daily Stock (-1=∞)
                  </label>
                  <input
                    type="number"
                    min={-1}
                    max={500}
                    value={editingItem.stockCount}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        stockCount: Math.max(-1, Math.round(Number(e.target.value))),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
                  />
                </div>
              </div>

              {/* Spice & Portion Size Deltas */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#57524D]">Spice (0–3)</label>
                  <select
                    value={editingItem.spiceLevel}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        spiceLevel: Number(e.target.value) as 0 | 1 | 2 | 3,
                      })
                    }
                    className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
                  >
                    <option value={0}>0 — None</option>
                    <option value={1}>1 — Mild</option>
                    <option value={2}>2 — Medium</option>
                    <option value={3}>3 — Spicy</option>
                  </select>
                </div>

                {(['S', 'M', 'L'] as const).map((sz) => (
                  <div key={sz} className="space-y-1">
                    <label className="text-xs font-semibold text-[#57524D]">
                      Size {sz} Delta
                    </label>
                    <input
                      type="number"
                      value={editingItem.sizes[sz]}
                      onChange={(e) =>
                        setEditingItem({
                          ...editingItem,
                          sizes: { ...editingItem.sizes, [sz]: Number(e.target.value) },
                        })
                      }
                      className="w-full px-3 py-2 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              {/* Add-ons / Modifiers Builder */}
              <div className="space-y-2 p-3.5 rounded-xl bg-[#FAF9F7] border border-[#EAE5DF]">
                <label className="text-xs font-semibold text-[#57524D]">
                  Dish Add-ons / Modifiers ({editingItem.modifiers.length})
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newModLabel}
                    onChange={(e) => setNewModLabel(e.target.value)}
                    placeholder="e.g. Extra Butter, Mint Chutney"
                    className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#E6E1DA] rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    max={2000}
                    value={newModPrice}
                    onChange={(e) => setNewModPrice(Number(e.target.value))}
                    className="w-24 px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E6E1DA] rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleAddModifier}
                    className="px-3 py-1.5 rounded-lg bg-[#171514] text-white text-xs font-semibold"
                  >
                    Add
                  </button>
                </div>
                {editingItem.modifiers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {editingItem.modifiers.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E6E1DA] text-xs"
                      >
                        <span>
                          {m.label} (+{restaurant.currencySymbol}
                          {m.price})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveModifier(m.id)}
                          className="text-[#B91C1C]"
                          aria-label={`Remove ${m.label}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#57524D]">
                    Deal / Promo Tag (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    placeholder="e.g. Deal -10%, Free scoop"
                    value={editingItem.promoBadge}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, promoBadge: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#57524D]">
                    Allergens (comma-separated)
                  </label>
                  <input
                    type="text"
                    placeholder="Contains dairy, Contains nuts"
                    value={allergenInput}
                    onChange={(e) => setAllergenInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
                  />
                </div>
              </div>

              {/* Optional Hindi & Nepali Translations */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#FAF9F7] border border-[#EAE5DF]">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#57524D]">
                    Hindi Name (हिन्दी — optional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    placeholder="e.g. पनीर टिक्का"
                    value={editingItem.translations?.hi?.name ?? ''}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        translations: {
                          ...editingItem.translations,
                          hi: {
                            name: e.target.value,
                            description: editingItem.translations?.hi?.description ?? '',
                          },
                        },
                      })
                    }
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E6E1DA] rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#57524D]">
                    Nepali Name (नेपाली — optional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    placeholder="e.g. पनिर टिक्का"
                    value={editingItem.translations?.ne?.name ?? ''}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        translations: {
                          ...editingItem.translations,
                          ne: {
                            name: e.target.value,
                            description: editingItem.translations?.ne?.description ?? '',
                          },
                        },
                      })
                    }
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E6E1DA] rounded-lg"
                  />
                </div>
              </div>

              {/* Photo Picker + Custom Photo Upload */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#57524D]">
                    Dish Photography (Preset or Custom Upload)
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171514] text-white text-xs font-semibold cursor-pointer hover:bg-[var(--brand-accent)] transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {uploadError && <p className="text-xs text-[#B91C1C]">{uploadError}</p>}

                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 items-center">
                  {/* Live current preview */}
                  <div className="rounded-xl overflow-hidden border-2 border-[var(--brand-accent)] aspect-square bg-[#EFECE7] relative">
                    <img
                      src={editingItem.imageUrl || DISH_PHOTO_PRESETS[0].url}
                      alt="Selected preview"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-0 inset-x-0 bg-[#171514]/75 text-white text-[9px] text-center py-0.5 font-semibold">
                      Active
                    </span>
                  </div>
                  {DISH_PHOTO_PRESETS.map((preset) => {
                    const selected = editingItem.imageUrl === preset.url;
                    return (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setEditingItem({ ...editingItem, imageUrl: preset.url })}
                        className={`rounded-xl overflow-hidden border-2 transition-all aspect-square ${
                          selected
                            ? 'border-[var(--brand-accent)]'
                            : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                        title={preset.label}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toggles */}
              <div className="flex items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-sm text-[#171514] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.isVeg}
                    onChange={(e) => setEditingItem({ ...editingItem, isVeg: e.target.checked })}
                    className="w-4 h-4 accent-[#15803D]"
                  />
                  Vegetarian dish
                </label>

                <label className="inline-flex items-center gap-2 text-sm text-[#171514] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.available}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, available: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#171514]"
                  />
                  Visible &amp; orderable
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#F0ECE6]">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#E6E1DA] text-sm font-semibold text-[#57524D] hover:text-[#171514]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Dish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
