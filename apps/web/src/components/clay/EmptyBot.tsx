import { ClayAvatar } from "@rakazo/ui-web/clay/clay-avatar";
import { EmptyMedia } from "@rakazo/ui-web/components/ui/empty";

const LOOKS = {
  calendar: "orange::shape_3",
  lists: "violet::shape_1",
  mail: "blue::shape_2",
  routines: "yellow::shape_4",
  tasks: "magenta::shape_6",
};

/** One character in an empty place, the same one each time. */
export function EmptyBot({ place }: { place: keyof typeof LOOKS }) {
  return (
    <EmptyMedia>
      <ClayAvatar identity={place} color={LOOKS[place]} size={112} />
    </EmptyMedia>
  );
}
