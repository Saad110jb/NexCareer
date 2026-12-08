import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Compass, Sparkles, UserCheck } from 'lucide-react';
import { api } from '../api/client';

type QuickEntity = {
  id: string;
  type: 'student' | 'course' | 'skill' | 'career';
  label: string;
  sublabel: string;
  route: string;
};

type QuickSearchResponse = {
  students: QuickEntity[];
  courses: QuickEntity[];
  skills: QuickEntity[];
  careers: QuickEntity[];
};

export function QuickEntityResults({
  query,
  onSelect,
}: {
  query: string;
  onSelect: () => void;
}) {
  const navigate = useNavigate();
  const [results, setResults] = useState<QuickSearchResponse | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      return;
    }
    const timer = window.setTimeout(() => {
      api
        .get('/search/quick', { params: { q: trimmed } })
        .then(({ data }) => setResults(data))
        .catch(() => setResults(null));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  if (!results) return null;

  const groups: { title: string; items: QuickEntity[]; Icon: typeof UserCheck }[] = [
    { title: 'Students', items: results.students ?? [], Icon: UserCheck },
    { title: 'Courses', items: results.courses ?? [], Icon: BookOpen },
    { title: 'Skills', items: results.skills ?? [], Icon: Sparkles },
    { title: 'Careers', items: results.careers ?? [], Icon: Compass },
  ].filter((g) => g.items.length > 0);

  if (groups.length === 0) return null;

  return (
    <div className="pt-1.5 mt-1.5 border-t border-[#E2E6EC] dark:border-[#1E293B] space-y-1">
      {groups.map(({ title, items, Icon }) => (
        <div key={title}>
          <div className="px-3 py-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-[#829AB1] dark:text-[#64748B]">
            {title}
          </div>
          {items.map((entity) => (
            <button
              key={`${entity.type}-${entity.id}`}
              type="button"
              onClick={() => {
                onSelect();
                navigate(entity.route);
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-[8px] text-left hover:bg-[#F0F4F8] dark:hover:bg-[#161E2E] transition-colors border-0 bg-transparent cursor-pointer"
            >
              <Icon size={16} className="text-[#4CB034] shrink-0" />
              <div className="min-w-0">
                <div className="text-[0.84rem] font-medium text-[#0B1F33] dark:text-[#F1F5F9] truncate">
                  {entity.label}
                </div>
                {entity.sublabel && (
                  <div className="text-[0.72rem] text-[#52606D] dark:text-[#94A3B8] truncate">
                    {entity.sublabel}
                  </div>
                )}
              </div>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
