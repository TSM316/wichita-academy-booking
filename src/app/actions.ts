"use server";

import { redirect } from "next/navigation";
import { createBlock, removeBlock, updateHours, updateLimits } from "@/lib/academy";
import { markAttendance } from "@/lib/attendance";
import { canMarkForOthers, cancelBooking, createBooking } from "@/lib/booking";
import { selectCalendar } from "@/lib/google/setup";
import { retryAllNow } from "@/lib/google/sync";
import { getGoogleConnection, setBayActive } from "@/lib/repo";
import { clearSession, getCurrentUser, startSession } from "@/lib/session";
import type { Role } from "@/lib/types";
import { changePassword, registerMember, authenticate, setMemberActive, setMemberRole } from "@/lib/users";

async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}

async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/");
  return user;
}

function withQuery(path: string, key: string, value: string): string {
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}${key}=${encodeURIComponent(value)}`;
}

export async function signIn(_prev: { error: string } | null, formData: FormData): Promise<{ error: string } | null> {
  const result = await authenticate(String(formData.get("email") || ""), String(formData.get("password") || ""));
  if (!result.ok) return { error: result.error };
  await startSession(result.user.id);
  if (result.user.role === "admin" || result.user.role === "staff") redirect("/today");
  redirect("/");
}

export async function signUp(_prev: { error: string } | null, formData: FormData): Promise<{ error: string } | null> {
  const password = String(formData.get("password") || "");
  if (password !== String(formData.get("confirm") || "")) return { error: "The two passwords do not match." };
  const result = await registerMember({
    parentName: String(formData.get("parentName") || ""),
    email: String(formData.get("email") || ""),
    phone: String(formData.get("phone") || ""),
    juniorName: String(formData.get("juniorName") || ""),
    password,
  });
  if (!result.ok) return { error: result.error };
  await startSession(result.userId);
  redirect("/");
}

export async function signOut() {
  await clearSession();
  redirect("/sign-in");
}

export async function updatePassword(_prev: { error: string } | null, formData: FormData): Promise<{ error: string } | null> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const password = String(formData.get("password") || "");
  if (password !== String(formData.get("confirm") || "")) return { error: "The two passwords do not match." };
  const result = await changePassword(user.id, String(formData.get("current") || ""), password);
  if (!result.ok) return { error: result.error };
  await startSession(user.id);
  redirect("/account?n=password");
}

export async function bookSlot(formData: FormData) {
  const user = await requireUser();
  const bayId = String(formData.get("bayId") || "");
  const date = String(formData.get("date") || "");
  const startHour = Number(formData.get("startHour"));
  const result = await createBooking({ userId: user.id, bayId, date, startHour });
  if (!result.ok) redirect(withQuery(`/bays/${bayId}?date=${encodeURIComponent(date)}`, "e", result.code));
  const connected = (await getGoogleConnection())?.status === "connected";
  redirect(`/bookings?n=${connected ? "booked-sync" : "booked"}`);
}

export async function cancelMine(formData: FormData) {
  const user = await requireUser();
  const result = await cancelBooking(String(formData.get("bookingId") || ""), user);
  if (!result.ok) redirect(`/bookings?e=${result.code}`);
  redirect("/bookings?n=canceled");
}

export async function checkIn(formData: FormData) {
  const user = await requireUser();
  const result = await markAttendance(String(formData.get("bookingId") || ""), "showed", user);
  if (!result.ok) redirect(`/bookings?e=${result.code}`);
  redirect("/bookings?n=showed");
}

export async function markDesk(formData: FormData) {
  const user = await requireUser();
  if (!canMarkForOthers(user.role)) redirect("/");
  const date = String(formData.get("date") || "");
  const status = formData.get("status") === "no_show" ? "no_show" : "showed";
  const result = await markAttendance(String(formData.get("bookingId") || ""), status, user);
  const back = `/today?date=${encodeURIComponent(date)}`;
  if (!result.ok) redirect(withQuery(back, "e", result.code));
  redirect(withQuery(back, "n", status === "showed" ? "showed" : "noshow"));
}

export async function adminCancel(formData: FormData) {
  const admin = await requireAdmin();
  const date = String(formData.get("date") || "");
  const result = await cancelBooking(String(formData.get("bookingId") || ""), admin);
  const back = date ? `/admin/bookings?date=${encodeURIComponent(date)}` : "/admin/bookings";
  if (!result.ok) redirect(withQuery(back, "e", result.code));
  redirect(withQuery(back, "n", "canceled"));
}

export async function saveHours(formData: FormData) {
  await requireAdmin();
  const days = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    dayOfWeek: day,
    closed: formData.get(`closed-${day}`) === "on",
    openHour: Number(formData.get(`open-${day}`)),
    closeHour: Number(formData.get(`close-${day}`)),
  }));
  const result = await updateHours(days);
  if (!result.ok) redirect(`/admin/hours?e=${result.code}`);
  redirect("/admin/hours?n=saved");
}

export async function saveBay(formData: FormData) {
  await requireAdmin();
  await setBayActive(String(formData.get("bayId") || ""), formData.get("active") === "1");
  redirect("/admin/hours?n=saved");
}

export async function saveLimits(formData: FormData) {
  await requireAdmin();
  const result = await updateLimits({
    maxPerDay: Number(formData.get("maxPerDay")),
    maxPerWeek: Number(formData.get("maxPerWeek")),
    advanceDays: Number(formData.get("advanceDays")),
    checkinLeadMinutes: Number(formData.get("checkinLeadMinutes")),
  });
  if (!result.ok) redirect(`/admin/limits?e=${result.code}`);
  redirect("/admin/limits?n=saved");
}

export async function saveBlock(formData: FormData) {
  await requireAdmin();
  const result = await createBlock({
    bayId: String(formData.get("bayId") || ""),
    startDate: String(formData.get("startDate") || ""),
    endDate: String(formData.get("endDate") || ""),
    allDay: formData.get("allDay") === "on",
    startHour: Number(formData.get("startHour")),
    endHour: Number(formData.get("endHour")),
    reason: String(formData.get("reason") || ""),
  });
  if (!result.ok) redirect(`/admin/blocks?e=${result.code}`);
  redirect("/admin/blocks?n=saved");
}

export async function deleteBlockAction(formData: FormData) {
  await requireAdmin();
  await removeBlock(String(formData.get("blockId") || ""));
  redirect("/admin/blocks?n=saved");
}

export async function saveMemberRole(formData: FormData) {
  const admin = await requireAdmin();
  const role = String(formData.get("role") || "");
  if (role !== "member" && role !== "staff" && role !== "admin") redirect("/admin/members?e=invalid");
  const result = await setMemberRole(admin.id, String(formData.get("userId") || ""), role as Role);
  if (!result.ok) redirect(`/admin/members?e=${result.code}`);
  redirect("/admin/members?n=saved");
}

export async function saveMemberActive(formData: FormData) {
  const admin = await requireAdmin();
  const result = await setMemberActive(admin.id, String(formData.get("userId") || ""), formData.get("active") === "1");
  if (!result.ok) redirect(`/admin/members?e=${result.code}`);
  redirect("/admin/members?n=saved");
}

export async function chooseCalendar(formData: FormData) {
  await requireAdmin();
  let result: Awaited<ReturnType<typeof selectCalendar>>;
  try {
    result = await selectCalendar(String(formData.get("calendarId") || ""));
  } catch {
    redirect("/admin/google?e=google");
  }
  if (!result.ok) redirect(`/admin/google?e=${result.code}`);
  redirect("/admin/google?n=calendar");
}

export async function retrySync() {
  await requireAdmin();
  await retryAllNow();
  redirect("/admin/google?n=sync");
}
