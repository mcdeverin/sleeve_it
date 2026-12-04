import GlassBottomSheet from "@/components/glass/GlassBottomSheet";
import GlassButton from "@/components/glass/GlassButton";
import { CONDITIONS, STATUSES } from "@/lib/format";
import { cn } from "@/lib/utils";

function Chip({ active, children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "focus-ring rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors",
        active
          ? "border-transparent bg-brand-deep text-white"
          : "border-[var(--line-strong)] text-ink-soft hover:text-ink"
      )}
    >
      {children}
    </button>
  );
}

function Group({ title, children }) {
  return (
    <div className="mb-5">
      <p className="eyebrow mb-2.5">{title}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

export default function FilterSheet({ open, onOpenChange, filters, setFilters, options }) {
  const toggle = (key, value) =>
    setFilters((prev) => ({ ...prev, [key]: prev[key] === value ? "" : value }));

  return (
    <GlassBottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Filters"
      description="Applied to the items loaded in this collection."
      footer={
        <div className="flex gap-2">
          <GlassButton
            variant="outline"
            className="flex-1"
            onClick={() =>
              setFilters({
                set: "",
                rarity: "",
                condition: "",
                status: "",
                finish: "",
                language: "",
                duplicates: false,
                unpriced: false,
              })
            }
          >
            Clear all
          </GlassButton>
          <GlassButton className="flex-1" onClick={() => onOpenChange(false)}>
            Show results
          </GlassButton>
        </div>
      }
    >
      {options.sets.length ? (
        <Group title="Set">
          {options.sets.slice(0, 18).map((set) => (
            <Chip key={set} active={filters.set === set} onClick={() => toggle("set", set)}>
              {set}
            </Chip>
          ))}
        </Group>
      ) : null}

      {options.rarities.length ? (
        <Group title="Rarity">
          {options.rarities.slice(0, 16).map((rarity) => (
            <Chip key={rarity} active={filters.rarity === rarity} onClick={() => toggle("rarity", rarity)}>
              {rarity}
            </Chip>
          ))}
        </Group>
      ) : null}

      <Group title="Condition">
        {CONDITIONS.map((condition) => (
          <Chip
            key={condition.value}
            active={filters.condition === condition.value}
            onClick={() => toggle("condition", condition.value)}
          >
            {condition.label}
          </Chip>
        ))}
      </Group>

      <Group title="Status">
        {STATUSES.map((status) => (
          <Chip
            key={status.value}
            active={filters.status === status.value}
            onClick={() => toggle("status", status.value)}
          >
            {status.label}
          </Chip>
        ))}
      </Group>

      {options.languages.length ? (
        <Group title="Language">
          {options.languages.map((language) => (
            <Chip
              key={language}
              active={filters.language === language}
              onClick={() => toggle("language", language)}
            >
              {language}
            </Chip>
          ))}
        </Group>
      ) : null}

      <Group title="Other">
        <Chip
          active={filters.duplicates}
          onClick={() => setFilters((prev) => ({ ...prev, duplicates: !prev.duplicates }))}
        >
          Duplicates only
        </Chip>
        <Chip
          active={filters.unpriced}
          onClick={() => setFilters((prev) => ({ ...prev, unpriced: !prev.unpriced }))}
        >
          Without a price
        </Chip>
      </Group>
    </GlassBottomSheet>
  );
}