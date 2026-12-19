import { Card, CardContent } from "@/components/ui/card";
import type { LucideIcon } from "lucide-react";

interface StatsCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  accentColor?: string;
  onClick?: () => void;
}

export function StatsCard({
  label,
  value,
  icon: Icon,
  accentColor = "text-primary",
  onClick,
}: StatsCardProps) {
  return (
    <Card
      onClick={onClick}
      className={
        onClick
          ? "cursor-pointer transition-all hover:shadow-md hover:border-accent/60 active:scale-[0.99]"
          : undefined
      }
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <CardContent className="p-6 flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-3xl font-bold mt-1">{value}</p>
        </div>
        <div className={`p-3 rounded-full bg-muted ${accentColor}`}>
          <Icon size={24} />
        </div>
      </CardContent>
    </Card>
  );
}
