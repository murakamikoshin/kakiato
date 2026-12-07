import { startWriting } from "@/app/actions/documents";
import { Landing } from "@/components/home/landing";
import { UseCasePicker } from "@/components/home/use-case-picker";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <Landing
      freeNote="月3件まで無料"
      picker={<UseCasePicker />}
      cta={(tone) => (
        <form action={startWriting}>
          <Button size="lg" variant={tone} type="submit">
            登録せずに書き始める
          </Button>
        </form>
      )}
    />
  );
}
