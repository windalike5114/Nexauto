import type {MarketingEvent} from '../../domain/marketing';

type Dependencies = {
    allowed: () => boolean;
    cookie: () => string;
    now: () => number;
    delay: (callback: () => void, milliseconds: number) => void;
    onPageHide: (callback: () => void) => void;
    send: (event: MarketingEvent, path: string) => void;
};
type Pending = {event: MarketingEvent; path: string; deadline: number};

function browserIdAvailable(cookie: string) {
    return cookie.split(';').some(value => /^\s*_fbp=fb\.\d\.\d{13}\.[A-Za-z0-9_-]{1,500}$/.test(value));
}

function flushPending(deps: Dependencies, pending: Map<string, Pending>, force: boolean) {
    try {
        const allowed = deps.allowed();
        const ready = browserIdAvailable(deps.cookie());
        for (const [id, item] of pending) {
            if (!allowed || force || ready || deps.now() >= item.deadline) {
                pending.delete(id);
                if (allowed) deps.send(item.event, item.path);
            }
        }
    } catch {
        pending.clear();
    }
}

export function makeCapiBrowserDispatcher(deps: Dependencies) {
    const pending = new Map<string, Pending>();
    let listening = false;
    let scheduled = false;
    const flush = (force: boolean) => flushPending(deps, pending, force);

    function schedule() {
        if (scheduled || pending.size === 0) return;
        scheduled = true;
        deps.delay(() => {
            scheduled = false;
            flush(false);
            schedule();
        }, 50);
    }

    return (event: MarketingEvent, path: string) => {
        if (!deps.allowed() || !event.event_id) return;
        if (browserIdAvailable(deps.cookie())) {
            deps.send(event, path);
            return;
        }
        if (!listening) {
            deps.onPageHide(() => flush(true));
            listening = true;
        }
        if (!pending.has(event.event_id)) {
            pending.set(event.event_id, {event, path, deadline: deps.now() + 2000});
        }
        schedule();
    };
}
