import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { isAxiosError } from "axios";
import {
  Eye,
  EyeOff,
  LogOut,
  UserRound,
  Heart,
  PencilLine,
  History,
} from "lucide-react";
import { useShop } from "@/context/Shop";

function useAccountForm() {
  const { account } = useShop();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(
    e: FormEvent<HTMLFormElement>,
    action: Parameters<typeof account>[0],
  ) {
    e.preventDefault();
    if (busy) return false;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await account(action, {
        ...Object.fromEntries(form),
        copyGuest: form.has("copyGuest"),
      });
      return true;
    } catch (err) {
      setError(
        (isAxiosError(err) && err.response?.data?.error) ||
          "Could not reach PikMyGadget. Please try again.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, submit };
}
function DisplayName({ name = "" }) {
  return (
    <label>
      Display name
      <input
        required
        name="name"
        maxLength={50}
        autoComplete="name"
        pattern=".*[^ ].*"
        defaultValue={name}
        placeholder="Your name"
      />
    </label>
  );
}
export function Account({ mode }: { mode: "login" | "register" | "logout" }) {
  const { user, saved, alerts } = useShop(),
    { busy, error, submit } = useAccountForm();
  const [visible, reveal] = useState(false);
  const register = mode === "register",
    logout = mode === "logout";
  if (!!user !== logout)
    return <Navigate replace to={user ? "/profile" : "/login"} />;
  const title = register ? "Create account" : logout ? "Log out" : "Log in";
  return (
    <section className="accountBox">
      <div className="accountIcon">
        {logout ? (
          <LogOut />
        ) : (
          <img width="32" height="32" src="/mark.svg" alt="" />
        )}
      </div>
      <h1>
        {register ? "Join PikMyGadget" : logout ? "Log out?" : "Welcome back"}
      </h1>
      <p>
        {logout
          ? "You’re signed in as @" +
            user?.username +
            ". Your wishlist and price alerts will stay in your account."
          : register
            ? "Save your favourite gadgets and track prices across devices."
            : "Log in to see your wishlist and price alerts."}
      </p>
      <form
        key={mode}
        className="accountForm"
        onSubmit={(e) => void submit(e, mode)}
      >
        {!logout && (
          <>
            {register && <DisplayName />}
            <label>
              Username
              <input
                required
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Your username"
                pattern="[a-zA-Z0-9_]{3,30}"
                title="Use 3–30 letters, numbers or underscores."
                maxLength={30}
              />
              {register && <small>3–30 letters, numbers or underscores</small>}
            </label>
            <label>
              Password
              <div className="passwordField">
                <input
                  required
                  type={visible ? "text" : "password"}
                  name="password"
                  autoComplete={register ? "new-password" : "current-password"}
                  placeholder={
                    register ? "At least 12 characters" : "Your password"
                  }
                  minLength={12}
                  maxLength={128}
                />
                <button
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => reveal(!visible)}
                >
                  {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            {register && (
              <small>
                Keep your password safe. Password recovery isn’t available yet.
              </small>
            )}
            {register && saved.length + alerts.length > 0 && (
              <label className="row">
                <input type="checkbox" name="copyGuest" />
                Copy this browser’s guest wishlist and alerts
              </label>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">
          {busy ? "Please wait…" : title}
        </button>
      </form>
      {logout ? (
        <Link to="/profile">Stay signed in</Link>
      ) : (
        <p>
          {register ? "Already a member? " : "New to PikMyGadget? "}
          <Link to={register ? "/login" : "/register"}>
            {register ? "Log in" : "Create account"}
          </Link>
        </p>
      )}
    </section>
  );
}

export function Profile() {
  const { user, saved, recent, view } = useShop(),
    { busy, error, submit } = useAccountForm();
  const [editing, edit] = useState(false);
  return (
    <>
      <div className="profileHead">
        <div className="accountIcon">
          {user ? (
            Array.from(user.name)[0]?.toUpperCase()
          ) : (
            <UserRound size={30} />
          )}
        </div>
        <div className="profileName">
          <h1>{user ? user.name : "Guest profile"}</h1>
          <p>
            {user
              ? "@" + user.username
              : "Log in to access your wishlist and alerts across devices."}
          </p>
        </div>
        <div className="row flex-wrap">
          {user ? (
            <>
              <button className="row" onClick={() => edit(!editing)}>
                <PencilLine size={16} />
                Edit name
              </button>
              <Link className="outlineBtn" to="/logout">
                Log out
              </Link>
            </>
          ) : (
            <>
              <Link className="primary" to="/login">
                Log in
              </Link>
              <Link className="outlineBtn" to="/register">
                Create account
              </Link>
            </>
          )}
        </div>
      </div>
      {editing && user && (
        <form
          className="accountForm panel"
          onSubmit={async (e) => {
            if (await submit(e, "name")) edit(false);
          }}
        >
          <DisplayName name={user.name} />
          {error && <p role="alert">{error}</p>}
          <div className="row">
            <button className="primary" disabled={busy}>
              Save changes
            </button>
            <button type="button" onClick={() => edit(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="row flex-wrap">
        <Link className="more" to="/wishlist">
          <Heart size={18} />
          Wishlist ({saved.length})
        </Link>
        {recent.length > 0 && (
          <button className="row" onClick={() => view([])}>
            <History size={17} />
            Clear viewing history
          </button>
        )}
      </div>
    </>
  );
}
