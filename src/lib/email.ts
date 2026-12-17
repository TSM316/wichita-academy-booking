export type BookingNotice = {
  type: "booked" | "canceled" | "showed" | "no_show";
  to: string;
  parentName: string;
  juniorName: string;
  bayName: string;
  whenLabel: string;
};

export async function sendBookingNotice(notice: BookingNotice): Promise<{ sent: false; reason: string }> {
  if (!process.env.SMTP_URL) {
    return {
      sent: false,
      reason: "Email is not configured. Set SMTP_URL when a free mail account is ready.",
    };
  }
  console.info("Email hook ready", notice.type, notice.to);
  return {
    sent: false,
    reason: "SMTP_URL is set, and the send function in src/lib/email.ts is the place to connect it.",
  };
}
