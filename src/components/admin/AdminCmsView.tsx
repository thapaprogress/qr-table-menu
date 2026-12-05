import React, { useState } from 'react';
import { Check, Database, Palette, Save, Wifi, Zap } from 'lucide-react';
import { ACCENT_PRESETS } from '../../data/seedData';
import type { AccentHex, RestaurantConfig } from '../../types';

interface AdminCmsViewProps {
  restaurant: RestaurantConfig;
  isSyncing: boolean;
  onSaveSettings: (next: Omit<RestaurantConfig, 'id'>) => Promise<void>;
  onSeedCatalog: () => Promise<void>;
}

export const AdminCmsView: React.FC<AdminCmsViewProps> = ({
  restaurant,
  isSyncing,
  onSaveSettings,
  onSeedCatalog,
}) => {
  const [name, setName] = useState(restaurant.name);
  const [heroTitle, setHeroTitle] = useState(restaurant.heroTitle);
  const [tagline, setTagline] = useState(restaurant.tagline);
  const [accentColor, setAccentColor] = useState<AccentHex>(restaurant.accentColor);
  const [wifiSsid, setWifiSsid] = useState(restaurant.wifiSsid);
  const [wifiPassword, setWifiPassword] = useState(restaurant.wifiPassword);
  const [taxRate, setTaxRate] = useState(restaurant.taxRate);
  const [loyaltyGoal, setLoyaltyGoal] = useState(restaurant.loyaltyGoal);
  const [loyaltyRewardText, setLoyaltyRewardText] = useState(restaurant.loyaltyRewardText);
  const [autoConfirmOrders, setAutoConfirmOrders] = useState(restaurant.autoConfirmOrders);
  const [estimatedPrepMinutes, setEstimatedPrepMinutes] = useState(
    restaurant.estimatedPrepMinutes
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        name: name.trim().slice(0, 80) || restaurant.name,
        heroTitle: heroTitle.trim().slice(0, 100) || restaurant.heroTitle,
        tagline: tagline.trim().slice(0, 140),
        accentColor,
        wifiSsid: wifiSsid.trim().slice(0, 64) || restaurant.wifiSsid,
        wifiPassword: wifiPassword.trim().slice(0, 64) || restaurant.wifiPassword,
        currency: restaurant.currency,
        currencySymbol: restaurant.currencySymbol,
        taxRate: Math.min(30, Math.max(0, Number(taxRate) || 0)),
        loyaltyGoal: Math.min(10000, Math.max(50, Number(loyaltyGoal) || 500)),
        loyaltyRewardText: loyaltyRewardText.trim().slice(0, 80) || restaurant.loyaltyRewardText,
        autoConfirmOrders,
        estimatedPrepMinutes: Math.min(90, Math.max(5, Number(estimatedPrepMinutes) || 14)),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171514]">Frontend CMS &amp; Kitchen Rules</h1>
          <p className="text-sm text-[#67625D]">
            Control live guest branding, color palette, Wi-Fi credentials, loyalty goals, and instant KDS routing.
          </p>
        </div>

        <button
          type="button"
          disabled={isSyncing}
          onClick={onSeedCatalog}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#E6E1DA] text-xs font-semibold text-[#171514] hover:border-[#CFC8BE] whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Database className="w-4 h-4 text-[var(--brand-accent)]" />
          {isSyncing ? 'Syncing Database...' : 'Sync Default Catalog to Firestore'}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Storefront Copy, Theme & Automation */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-[#F0ECE6] pb-3">
              <Palette className="w-5 h-5 text-[var(--brand-accent)]" />
              <h2 className="text-base font-semibold text-[#171514]">
                Storefront Branding &amp; Theme
              </h2>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#57524D]">Restaurant Name</label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#57524D]">Guest Menu Hero Title</label>
              <input
                type="text"
                required
                maxLength={100}
                value={heroTitle}
                onChange={(e) => setHeroTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#57524D]">Storefront Tagline</label>
              <textarea
                rows={2}
                maxLength={140}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)] resize-none"
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="text-xs font-semibold text-[#57524D]">Primary Brand Accent</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {ACCENT_PRESETS.map((preset) => {
                  const selected = accentColor === preset.hex;
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => setAccentColor(preset.hex)}
                      className={`p-3 rounded-xl border text-left space-y-2 transition-all ${
                        selected
                          ? 'border-[#171514] bg-[#FAF9F7]'
                          : 'border-[#E6E1DA] bg-white hover:border-[#CFC8BE]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="w-6 h-6 rounded-full"
                          style={{ backgroundColor: preset.hex }}
                        />
                        {selected && <Check className="w-4 h-4 text-[#171514]" />}
                      </div>
                      <p className="text-xs font-semibold text-[#171514]">{preset.label}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Kitchen Automation Toggle */}
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-[#F0ECE6] pb-3">
              <Zap className="w-5 h-5 text-[var(--brand-accent)]" />
              <h2 className="text-base font-semibold text-[#171514]">
                Kitchen Routing &amp; Live ETA Defaults
              </h2>
            </div>

            <div className="flex items-start justify-between gap-4 p-4 rounded-xl bg-[#FAF9F7] border border-[#EAE5DF]">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#171514]">
                  Auto-confirm guest orders straight to Kitchen (KDS)
                </p>
                <p className="text-xs text-[#67625D] leading-relaxed">
                  When enabled, Guest self-orders bypass manual Floor confirmation and appear immediately on Grill, Fry, and Bar displays.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoConfirmOrders}
                onClick={() => setAutoConfirmOrders((prev) => !prev)}
                className={`relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer ${
                  autoConfirmOrders ? 'bg-[#15803D]' : 'bg-[#D6D1CA]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transform transition-transform mt-1 ${
                    autoConfirmOrders ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#57524D]">
                  Default Guest Order ETA (minutes)
                </label>
                <input
                  type="number"
                  min={5}
                  max={90}
                  value={estimatedPrepMinutes}
                  onChange={(e) => setEstimatedPrepMinutes(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#57524D]">Tax Rate (%)</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  step="0.5"
                  value={taxRate}
                  onChange={(e) => setTaxRate(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right 5 cols: Guest Wi-Fi & Loyalty + Publish */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-[#F0ECE6] pb-3">
              <Wifi className="w-5 h-5 text-[var(--brand-accent)]" />
              <h2 className="text-base font-semibold text-[#171514]">
                Guest Zone Wi-Fi &amp; Rewards
              </h2>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#57524D]">Wi-Fi Network (SSID)</label>
              <input
                type="text"
                required
                maxLength={64}
                value={wifiSsid}
                onChange={(e) => setWifiSsid(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#57524D]">Wi-Fi Password</label>
              <input
                type="text"
                required
                maxLength={64}
                value={wifiPassword}
                onChange={(e) => setWifiPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#57524D]">
                Loyalty Reward Goal (points)
              </label>
              <input
                type="number"
                min={50}
                max={10000}
                value={loyaltyGoal}
                onChange={(e) => setLoyaltyGoal(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#57524D]">Reward Caption</label>
              <input
                type="text"
                required
                maxLength={80}
                value={loyaltyRewardText}
                onChange={(e) => setLoyaltyRewardText(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 px-4 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-60 min-h-[46px]"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Publishing live...' : 'Publish Changes to Guest Frontend'}
            </button>
          </section>
        </div>
      </form>
    </div>
  );
};
