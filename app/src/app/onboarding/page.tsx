"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Camera, Check } from "lucide-react";
import { useMarket } from "@/lib/store";
import { AuthFrame, AuthSteps } from "@/components/auth/AuthFrame";

// Save the details used on a public student profile.
export default function Page() {
    const router = useRouter();
    const { profile, updateProfile } = useMarket();
    const [name, setName] = useState(profile.name);
    const [faculty, setFaculty] = useState(profile.faculty);
    const [year, setYear] = useState(profile.year);
    const [pickup, setPickup] = useState(profile.pickup);
    const [submitting, setSubmitting] = useState(false);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!name.trim() || submitting) return;

        setSubmitting(true);
        try {
            if (await updateProfile({ name: name.trim(), faculty, year, pickup })) router.push("/home");
        } finally {
            setSubmitting(false);
        }
    };

    return <AuthFrame>
        <form className="auth-card auth-step-card profile-card" onSubmit={submit}>
            <AuthSteps step={2} />
            <h1>Make yourself at home</h1>
            <span className="verified-pill">Verified UM student</span>
            <div className="profile-photo-row">
                <span className="onboard-avatar">{name.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join("").toUpperCase() || "UM"}</span>
                <span className="avatar-demo"><Camera size={16} /> Avatar upload unavailable in demo</span>
            </div>
            <label className="field">
                <span className="field-label">Display name</span>
                <input value={name} onChange={event => setName(event.target.value)} required maxLength={60} />
            </label>
            <div className="auth-profile-fields">
                <label className="field">
                    <span className="field-label">Faculty</span>
                    <select value={faculty} onChange={event => setFaculty(event.target.value)}>
                        {["Faculty of Science", "Faculty of Computer Science and Information Technology", "Faculty of Engineering", "Faculty of Arts and Social Sciences", "Faculty of Medicine", "Faculty of Business and Economics", "Faculty of Law", "Faculty of Education"].map(value => <option key={value}>{value}</option>)}
                    </select>
                </label>
                <label className="field">
                    <span className="field-label">Year of study</span>
                    <select value={year} onChange={event => setYear(event.target.value)}>
                        {Array.from({ length: 7 }, (_, index) => <option key={index}>Year {index + 1}</option>)}
                    </select>
                </label>
            </div>
            <label className="field">
                <span className="field-label">Preferred public pickup</span>
                <select value={pickup} onChange={event => setPickup(event.target.value)}>
                    <option>Central Library · public entrance</option>
                    <option>Faculty of Science</option>
                    <option>Student Union</option>
                    <option>Campus library</option>
                    <option>Agree in chat</option>
                </select>
            </label>
            <button type="submit" className="primary-button" disabled={submitting}>
                <Check size={17} /> Complete profile
            </button>
            {submitting && <small role="status">Saving your profile…</small>}
        </form>
    </AuthFrame>;
}
