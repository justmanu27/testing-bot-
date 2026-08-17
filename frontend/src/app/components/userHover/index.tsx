import React, { useContext, useState, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { GlobalStateType } from "../../../utils/typesInterface";
import { GlobalStateContext } from "../../../globalState";

interface UserHoverProps {
  user_id: string;
  border?: boolean;
}

interface UserInfo {
  firstName: string;
  lastName: string;
  imageUrl: string;
  identifier: string;
  role: string;
}

const displayRole: { [key: string]: string } = {
  "org:admin": "Admin",
  "org:editor": "Editor",
  "org:viewer": "Viewer",
}

const UserHover: React.FC<UserHoverProps> = ({ user_id, border = true }) => {
  const { organizationMemberships } = useContext(GlobalStateContext) as GlobalStateType;
  const [isHovering, setIsHovering] = useState(false);
  const [hoverPosition, setHoverPosition] = useState<{ top: number; left: number } | null>(null);
  const userRef = useRef<HTMLDivElement>(null);

  // Fallback user after multi-tenancy removal
  const fallBackUser: UserInfo = { firstName: "System", lastName: "User", imageUrl: "", identifier: "", role: "org:admin" };

  // In single-tenant mode, organizationMemberships is undefined, so we always use fallback
  const membership = organizationMemberships?.find((m) => m.user_id === user_id);
  const user: UserInfo = membership
    ? {
      firstName: String(membership.firstName ?? "Unknown"),
      lastName: String(membership.lastName ?? ""),
      imageUrl: String(membership.imageUrl ?? ""),
      identifier: String(membership.identifier ?? ""),
      role: membership.role
    }
    : fallBackUser;

  useLayoutEffect(() => {
    if (isHovering && userRef.current) {
      const rect = userRef.current.getBoundingClientRect();
      setHoverPosition({
        top: rect.bottom + window.scrollY + 10, // 10px below the element
        left: rect.left + window.scrollX + rect.width / 2
      });
    } else {
      setHoverPosition(null);
    }
  }, [isHovering]);

  const HoverContent = () => (
    hoverPosition && (
      <div
        style={{
          position: 'absolute',
          top: `${hoverPosition.top}px`,
          left: `${hoverPosition.left}px`,
          transform: 'translate(-50%, 0)',
          zIndex: 1000
        }}
        className="bg-white dark:bg-black border border-black/20 dark:border-white/20 rounded-lg shadow-lg overflow-hidden"
      >
        <div className="flex items-center p-4">
          <img src={user?.imageUrl} alt="User" className="w-8 h-8 rounded-full" />
          <div className="flex flex-col text-sm justify-center mx-2 whitespace-nowrap mb-1">
            <div className="">{user?.firstName} {user?.lastName}</div>
            {user?.identifier && displayRole[user?.role] && (
              <div className="text-xs font-light text-black/80 dark:text-white/80">{user?.identifier} | {displayRole[user?.role]}</div>
            )}
          </div>
        </div>
      </div>
    )
  );

  return (
    <>
      <div
        ref={userRef}
        className={`inline-block rounded-full ${border ? "border border-black/20 dark:border-white/20 px-2 py-1 hover:shadow-md" : ""} cursor-pointer transition-all duration-300 whitespace-nowrap`}
        onMouseEnter={() => setIsHovering(true)}
        onMouseLeave={() => setIsHovering(false)}
      >
        {user ? (
          <p>
            {user?.firstName} {user?.lastName ? user?.lastName[0] : ""}
          </p>
        ) : (
          <p>
            Loading...
          </p>
        )}
      </div>
      {isHovering && createPortal(<HoverContent />, document.body)}
    </>
  );
};

export default UserHover;