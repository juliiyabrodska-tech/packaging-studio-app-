import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coffee,
  Briefcase,
  Mail,
  ExternalLink,
  Send,
  Info,
  Settings,
  Terminal,
  FileDown,
  BookOpen,
} from 'lucide-react';
import { AuditLogEntry } from '../types';

interface FooterBusinessPanelProps {
  bmcUsername: string;
  onChangeBmcUsername: (val: string) => void;
  contactEmail: string;
  onChangeContactEmail: (val: string) => void;
  socialLink: string;
  onChangeSocialLink: (val: string) => void;
  auditLog: AuditLogEntry[];
  onExportPDF: () => void;
  canExportPDF: boolean;
  exportLockReason: string;
  onOpenAbout: () => void;
}

export const FooterBusinessPanel: React.FC<FooterBusinessPanelProps> = ({
  bmcUsername,
  onChangeBmcUsername,
  contactEmail,
  onChangeContactEmail,
  socialLink,
  onChangeSocialLink,
  auditLog,
  onExportPDF,
  canExportPDF,
  exportLockReason,
  onOpenAbout,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showBmcConfig, setShowBmcConfig] = useState(false);
  const [showContactConfig, setShowContactConfig] = useState(false);
  const [developerMode, setDeveloperMode] = useState(
    () => localStorage.getItem('packcraft_dev_mode') === 'true'
  );

  const supportHref = bmcUsername.trim()
    ? bmcUsername.startsWith('http')
      ? bmcUsername
      : `https://www.buymeacoffee.com/${bmcUsername}`
    : '';

  return (
    <div className="border-t border-[#B6C4C5] dark:border-[#334045] bg-[#EAE4D9] dark:bg-[#192024] text-[#1E3340] dark:text-[#E2DED6]">
      <div className="px-4 md:px-6 py-3 space-y-3">
        {/* Compact Project & Technical Status Strip with Footer PDF Spec Button */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs text-[#334155] dark:text-[#9AA4A9]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              id="footer-btn-pdf-spec"
              disabled={!canExportPDF}
              onClick={onExportPDF}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors ${
                canExportPDF
                  ? 'bg-[#0B2545] text-white hover:bg-[#133863] cursor-pointer shadow-xs'
                  : 'bg-[#B6C4C5]/40 text-[#465760] dark:text-[#9AA4A9] cursor-not-allowed border border-[#B6C4C5] opacity-75'
              }`}
              title={canExportPDF ? 'Generate Production PDF Specification' : exportLockReason}
            >
              <FileDown className={`w-3.5 h-3.5 ${canExportPDF ? 'text-[#3DDC97]' : 'text-[#5D6E76]'}`} />
              <span>PDF Spec</span>
            </button>
            {!canExportPDF && (
              <span className="text-[11px] text-[#8F372B] dark:text-[#E5A79C] font-medium" role="status">
                Locked: {exportLockReason}
              </span>
            )}
            <button
              type="button"
              onClick={onOpenAbout}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0B2545] transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#0B2545] dark:text-[#3DDC97]" />
              <span>About Studio</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            aria-expanded={isOpen}
            aria-controls="footer-business-drawer"
            className="inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#1E2529] hover:border-[#0B2545] dark:hover:border-[#3DDC97] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] transition-colors shrink-0 cursor-pointer"
          >
            <span>Business, Support & Settings</span>
            {isOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-[#0B2545] dark:text-[#3DDC97]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[#334155] dark:text-[#9AA4A9]" />
            )}
          </button>
        </div>

        {/* Collapsible Business, Support & Developer Settings Drawer */}
        {isOpen && (
          <div id="footer-business-drawer" className="space-y-4 pt-3 border-t border-[#B6C4C5] dark:border-[#334045]">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Support Section */}
              <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                    <Coffee className="w-4 h-4 text-[#0E5B66] dark:text-[#4EA3AD]" />
                    <span>Support the Project</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBmcConfig(!showBmcConfig)}
                    className="inline-flex items-center gap-1 text-xs text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#0E5B66] dark:hover:text-[#4EA3AD] transition-colors cursor-pointer bg-transparent border-0"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>{showBmcConfig ? 'Hide Link Settings' : 'Configure Link'}</span>
                  </button>
                </div>

                {showBmcConfig && (
                  <div className="bg-[#EAE4D9] dark:bg-[#171C1F] p-3 rounded-sm border border-[#B6C4C5] dark:border-[#334045] space-y-2">
                    <label htmlFor="input-bmc-link" className="block text-xs text-[#465760] dark:text-[#9AA4A9]">
                      Support / Coffee / Tip URL or Username
                    </label>
                    <input
                      id="input-bmc-link"
                      type="text"
                      value={bmcUsername}
                      onChange={(e) => onChangeBmcUsername(e.target.value)}
                      placeholder="https://..."
                      className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] font-mono text-xs rounded-sm px-2.5 py-2 focus:border-[#0E5B66] focus:outline-none"
                    />
                  </div>
                )}

                <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
                  PackCraft Studio demonstrates rapid CAD prototyping, Lean workflow tooling, and client-side manufacturing calculations.
                </p>

                {supportHref ? (
                  <a
                    href={supportHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    id="btn-buy-me-coffee"
                    className="inline-flex w-full items-center justify-center gap-2 px-4 py-2 rounded-sm border border-[#0E5B66] bg-[#DCEAEA] hover:bg-[#CFE1E1] dark:bg-[#1A393F] dark:hover:bg-[#23484F] text-[#0E5B66] dark:text-[#E2F0F2] text-xs font-semibold transition-colors"
                  >
                    <span>Support the Project</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowBmcConfig(true)}
                    className="inline-flex w-full items-center justify-center gap-2 px-4 py-2 rounded-sm border border-dashed border-[#B6C4C5] dark:border-[#334045] text-xs text-[#5D6E76] dark:text-[#9AA4A9] hover:border-[#0E5B66] transition-colors cursor-pointer bg-transparent"
                  >
                    <span>Configure support link in Settings</span>
                  </button>
                )}
              </div>

              {/* Business & Automation Section */}
              <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                    <Briefcase className="w-4 h-4 text-[#0E5B66] dark:text-[#4EA3AD]" />
                    <span>Business & Automation Inquiry</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowContactConfig(!showContactConfig)}
                    className="inline-flex items-center gap-1 text-xs text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#0E5B66] dark:hover:text-[#4EA3AD] transition-colors cursor-pointer bg-transparent border-0"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>{showContactConfig ? 'Hide Settings' : 'Configure Contact'}</span>
                  </button>
                </div>

                {showContactConfig && (
                  <div className="bg-[#EAE4D9] dark:bg-[#171C1F] p-3 rounded-sm border border-[#B6C4C5] dark:border-[#334045] space-y-2.5">
                    <div>
                      <label htmlFor="input-contact-email" className="block text-xs text-[#465760] dark:text-[#9AA4A9] mb-1">
                        Inquiry Email
                      </label>
                      <input
                        id="input-contact-email"
                        type="email"
                        value={contactEmail}
                        onChange={(e) => onChangeContactEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] font-mono text-xs rounded-sm px-2.5 py-2 focus:border-[#0E5B66] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="input-social-link" className="block text-xs text-[#465760] dark:text-[#9AA4A9] mb-1">
                        Profile Link (Website / Social)
                      </label>
                      <input
                        id="input-social-link"
                        type="url"
                        value={socialLink}
                        onChange={(e) => onChangeSocialLink(e.target.value)}
                        placeholder="https://..."
                        className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] font-mono text-xs rounded-sm px-2.5 py-2 focus:border-[#0E5B66] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
                  Looking to streamline operations with Lean methodology, custom packaging configurators, or workflow automations? Reach out directly using the links below.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {contactEmail.trim() ? (
                    <a
                      href={`mailto:${contactEmail}?subject=${encodeURIComponent(
                        'Business Process Automation & Packaging Tooling Inquiry'
                      )}&body=${encodeURIComponent(
                        'Hello! I am interested in business process automation, Lean optimization, or custom CAD tooling. Our requirements: '
                      )}`}
                      id="btn-order-custom-model"
                      className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
                      <span>Order Automation</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowContactConfig(true)}
                      className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-sm border border-dashed border-[#B6C4C5] dark:border-[#334045] text-xs text-[#5D6E76] dark:text-[#9AA4A9] hover:border-[#0E5B66] transition-colors cursor-pointer bg-transparent"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Set Email in Settings</span>
                    </button>
                  )}

                  {socialLink.trim() ? (
                    <a
                      href={socialLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      id="btn-business-contact"
                      className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] transition-colors"
                    >
                      <Send className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
                      <span>Visit Profile</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowContactConfig(true)}
                      className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-sm border border-dashed border-[#B6C4C5] dark:border-[#334045] text-xs text-[#5D6E76] dark:text-[#9AA4A9] hover:border-[#0E5B66] transition-colors cursor-pointer bg-transparent"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Set Link in Settings</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Developer Mode Toggle & Hidden Diagnostics Log */}
            <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm p-3 space-y-2.5">
              <label
                htmlFor="toggle-developer-mode"
                className="flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2 text-xs font-medium text-[#1E3340] dark:text-[#E2DED6]">
                  <Terminal className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
                  <span>Developer Mode</span>
                </span>
                <span className="relative inline-flex items-center">
                  <input
                    id="toggle-developer-mode"
                    type="checkbox"
                    role="switch"
                    aria-checked={developerMode}
                    checked={developerMode}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setDeveloperMode(val);
                      try {
                        localStorage.setItem('packcraft_dev_mode', String(val));
                      } catch {}
                    }}
                    className="sr-only peer"
                  />
                  <span className="w-8 h-4 bg-[#B6C4C5] dark:bg-[#334045] rounded-full peer peer-checked:bg-[#0E5B66] peer-focus-visible:ring-2 peer-focus-visible:ring-[#0E5B66] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-[#FAF8F4] after:rounded-full after:h-3 after:w-3 after:transition-transform peer-checked:after:translate-x-4" />
                </span>
              </label>

              {developerMode && (
                <div className="border-t border-[#B6C4C5] dark:border-[#334045] pt-2 space-y-1 max-h-40 overflow-y-auto text-[11px] font-mono text-[#5D6E76] dark:text-[#9AA4A9]">
                  <div className="text-[#1E3340] dark:text-[#E2DED6] pb-1">
                    Session event log ({auditLog.length} entries)
                  </div>
                  {auditLog.map((log) => (
                    <div key={log.id} className="flex justify-between gap-2">
                      <span className="truncate">
                        {log.actor}: {log.action}
                      </span>
                      <span className="shrink-0">
                        {log.version} ·{' '}
                        {new Date(log.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
