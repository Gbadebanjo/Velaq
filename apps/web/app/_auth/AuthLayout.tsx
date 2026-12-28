import { scene_forgot, scene_pob0, scene_pob1, scene_pob2, scene_pob3, scene_pob4, scene_signin, scene_signup0, scene_signup1 } from "../_proto/snippets";
import { AuthHeader } from "./AuthHeader";
import { SsoButtons } from "./SsoButtons";

const SCENES = { signin: scene_signin, signup0: scene_signup0, signup1: scene_signup1, forgot: scene_forgot, pob0: scene_pob0, pob1: scene_pob1, pob2: scene_pob2, pob3: scene_pob3, pob4: scene_pob4 };
export type Scene = keyof typeof SCENES;

/**
 * Every sign-in step, exactly as designed: the website header, the explainer visual on the left
 * (a person with a phone that animates what the step does) and the form card on the right.
 */
export function AuthLayout({ title, intro, children, footer, icon, scene, steps, sso = false, top }: {
  title: string;
  /** Kept for the pages that wait on an email: picks the matching visual. */
  icon?: "mail" | "key";
  intro?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scene?: Scene;
  /** [current, total] for the step dots above the title. */
  steps?: [number, number];
  /** Show the Google and Apple buttons. */
  sso?: boolean;
  /** Shown above the title (the onboarding step bar). */
  top?: React.ReactNode;
}) {
  const which: Scene = scene ?? (icon === "mail" ? "signup1" : icon === "key" ? "forgot" : "signin");
  return (
    <div className="p-root p-auth">
      <AuthHeader showSignIn={which !== "signin"} showSignUp={which !== "signup0" && which !== "signup1"} />
      <div className="p-ob">
        <div className="p-ob-in">
          <div className="p-ob-scene" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SCENES[which] }} />
          <main className="p-ob-form p-pageIn">
            {steps ? (
              <div className="p-wsteps" aria-label={`Step ${steps[0]} of ${steps[1]}`}>
                {Array.from({ length: steps[1] }, (_, i) => <i key={i} className={i < steps[0] ? "p-on" : ""} />)}
              </div>
            ) : null}
            {top}
            <h2>{title}</h2>
            {intro ? <div className="p-w-mut auth-intro" style={{ margin: "0 0 20px" }}>{intro}</div> : null}
            {sso ? <SsoButtons /> : null}
            {children}
            {footer ? <div className="p-w-mut auth-foot">{footer}</div> : null}
          </main>
        </div>
      </div>
    </div>
  );
}
