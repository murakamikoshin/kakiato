import { startWriting } from "@/app/actions/documents";
import { Landing } from "@/components/home/landing";
import { UseCasePicker } from "@/components/home/use-case-picker";

export default function HomePage() {
  return (
    <Landing
      freeNote="月3件まで無料"
      picker={<UseCasePicker />}
      cta={(className, children) => (
        <form action={startWriting}>
          <button type="submit" className={className}>
            {children}
          </button>
        </form>
      )}
    />
  );
}
