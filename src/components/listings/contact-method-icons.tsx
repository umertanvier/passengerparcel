import {
  MailIcon,
  MessageCircleIcon,
  MessagesSquareIcon,
  PhoneIcon,
  type LucideIcon,
} from "lucide-react";
import { CONTACT_METHOD_LABELS, type ContactMethod } from "@/lib/listing-rules";

export const CONTACT_ICONS: Record<ContactMethod, LucideIcon> = {
  whatsapp: MessageCircleIcon,
  phone: PhoneIcon,
  email: MailIcon,
  messaging: MessagesSquareIcon,
};

/** Which ways the traveller can be contacted (labels only, never the details). */
export function ContactMethodIcons({ methods }: { methods: ContactMethod[] }) {
  if (methods.length === 0) return null;
  return (
    <ul className="flex items-center gap-1.5" aria-label="Contact options">
      {methods.map((m) => {
        const Icon = CONTACT_ICONS[m];
        return (
          <li
            key={m}
            title={CONTACT_METHOD_LABELS[m]}
            className="inline-flex size-7 items-center justify-center rounded-full bg-sky-mist text-navy"
          >
            <Icon className="size-3.5" aria-hidden="true" />
            <span className="sr-only">{CONTACT_METHOD_LABELS[m]}</span>
          </li>
        );
      })}
    </ul>
  );
}
