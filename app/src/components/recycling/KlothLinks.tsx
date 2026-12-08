import { ArrowUpRight, MapPin, ListChecks } from "lucide-react";
import styles from "@/app/recycle/recycle.module.css";

export const ACCEPTED_URL = "https://www.klothcircularity.com/recyclableitems";
export const BIN_MAP_URL = "https://www.klothcircularity.com/bin-map";
export const KLOTH_CREDIT = "Recycling information provided by Kloth Cares (Kloth Malaysia Sdn. Bhd.).";

// Students arrange their own drop-off at a Kloth Cares collection bin.
export function KlothLinks({ compact = false }: { compact?: boolean }) {
    return <div className={`${styles.klothLinks} ${compact ? styles.compactLinks : ""}`}>
        <a href={ACCEPTED_URL} target="_blank" rel="noopener noreferrer" className={styles.klothLink}>
            <ListChecks size={17} /> Accepted items <ArrowUpRight size={15} />
        </a>
        <a href={BIN_MAP_URL} target="_blank" rel="noopener noreferrer" className={styles.klothLink}>
            <MapPin size={17} /> Bin map <ArrowUpRight size={15} />
        </a>
    </div>;
}

export function KlothCredit() {
    return <p className={styles.credit}>{KLOTH_CREDIT}</p>;
}
