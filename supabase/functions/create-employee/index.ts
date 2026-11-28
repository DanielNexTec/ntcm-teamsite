import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const allowedRoles = [
  "Owner",
  "Director",
  "Administrator",
  "Department Manager",
  "Senior Employee",
  "Employee",
  "Trainee",
];

const allowedDepartments = [
  "Development",
  "UI/UX Design",
  "Customer Support",
  "Quality Assurance",
  "Management",
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    if (req.method !== "POST") {
      return respond({ error: "Method not allowed." }, 405);
    }

    const authHeader = req.headers.get("Authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return respond({ error: "Authentication required." }, 401);
    }

    const token = authHeader.slice(7);
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: {
        headers: { Authorization: `Bearer ${token}` },
      },
    });

    const { data: authData, error: authError } =
      await userClient.auth.getUser();

    if (authError || !authData.user) {
      return respond({ error: "Invalid session." }, 401);
    }

    const { data: caller, error: profileError } = await userClient
      .from("employee_profiles")
      .select("role, is_active")
      .eq("id", authData.user.id)
      .single();

    if (
      profileError ||
      !caller ||
      !caller.is_active ||
      !["Owner", "Director", "Administrator"].includes(caller.role)
    ) {
      return respond({ error: "You are not authorised to create employees." }, 403);
    }

    const body = await req.json();

    const email = String(body.email ?? "").trim().toLowerCase();
    const fullName = String(body.full_name ?? "").trim();
    const role = String(body.role ?? "");
    const department = String(body.department ?? "");

    if (!email || !fullName || !role || !department) {
      return respond({ error: "All fields are required." }, 400);
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return respond({ error: "Enter a valid email address." }, 400);
    }

    if (!allowedRoles.includes(role) || !allowedDepartments.includes(department)) {
      return respond({ error: "Invalid role or department." }, 400);
    }

    // Only the Owner can appoint another Owner or management member.
    if (
      ["Owner", "Director", "Administrator"].includes(role) &&
      caller.role !== "Owner"
    ) {
      return respond(
        { error: "Only the Owner can appoint management members." },
        403,
      );
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    const { data: inviteData, error: inviteError } =
      await adminClient.auth.admin.inviteUserByEmail(email, {
        data: {
          full_name: fullName,
          role,
          department,
        },
      });

    if (inviteError || !inviteData.user) {
      return respond(
        { error: inviteError?.message ?? "Invitation could not be created." },
        400,
      );
    }

    const { error: updateError } = await adminClient
      .from("employee_profiles")
      .update({
        full_name: fullName,
        role,
        department,
        is_active: true,
      })
      .eq("id", inviteData.user.id);

    if (updateError) {
      console.error("Profile update failed:", updateError.message);
      return respond({
        ok: true,
        warning: "Invitation sent, but the employee profile needs attention.",
      });
    }

    return respond({
      ok: true,
      message: "Employee invitation sent successfully.",
      employee: {
        id: inviteData.user.id,
        email,
        full_name: fullName,
        role,
        department,
      },
    });
  } catch (error) {
    console.error(error);
    return respond({ error: "An unexpected server error occurred." }, 500);
  }
});