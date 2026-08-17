import {
  Combobox,
  ComboboxItem,
  ComboboxList,
  ComboboxProvider,
} from "@ariakit/react";
import * as RadixSelect from "@radix-ui/react-select";
import { matchSorter } from "match-sorter";
import { useMemo, useState, useEffect, useRef } from "react";
import { CheckIcon, SearchIcon } from "lucide-react";

interface SearchSelectProps {
  label: string;
  allItems: string[];
  selectedItems: string[];
  onSelect: (value: string | null) => void;
  icon?: React.ReactNode;
}

export default function SearchSelect({ label, allItems, selectedItems, onSelect, icon }: SearchSelectProps) {
  const [open, setOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const comboboxRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    if (!searchValue) return allItems;
    return matchSorter(allItems, searchValue);
  }, [searchValue, allItems]);

  useEffect(() => {
    if (open) {
      setTimeout(() => {
        comboboxRef.current?.focus();
      }, 0);
    }
  }, [open, searchValue]);

  return (
    <div className="w-min whitespace-nowrap text-sm">
      <RadixSelect.Root
        onValueChange={(newValue) => {
          onSelect(newValue);
          setSearchValue("");
        }}
        open={open}
        onOpenChange={setOpen}
      >
        <ComboboxProvider
          open={open}
          setOpen={setOpen}
          value={searchValue}
          setValue={setSearchValue}
          resetValueOnHide
          includesBaseElement={false}
        >
          <RadixSelect.Trigger aria-label="Language" className="hover:bg-[#f5f5f5] transition-colors duration-200 border border-[#d2cdcd] rounded-md flex bg-white items-center justify-between py-1 px-3 focus:outline-none">
            <RadixSelect.Icon className="pr-2">
              {icon}
            </RadixSelect.Icon>
            <RadixSelect.Value>
              {label}
            </RadixSelect.Value>
          </RadixSelect.Trigger>
          <RadixSelect.Content
            role="dialog"
            aria-label="Languages"
            position="popper"
            className=""
            sideOffset={4}
            alignOffset={0}
          >
            <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-t-md border border-[#d2cdcd]">
              <div className="">
                <SearchIcon size={14} />
              </div>
              <Combobox
                ref={comboboxRef}
                autoSelect
                placeholder="Search languages"
                className="focus:outline-none"
                onBlurCapture={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
              />
            </div>
            <ComboboxList className="bg-white rounded-b-md border-b border-l border-r border-[#d2cdcd] max-h-[400px] overflow-y-auto">
              {matches.map((item) => (selectedItems.includes(item) ? (
                <RadixSelect.Item
                  key={item}
                  value={item}
                  asChild
                  className="px-4 py-2 border-t border-[#d2cdcd] cursor-default bg-[#f5f5f5]"
                >
                  <ComboboxItem>
                    <div className="flex items-center gap-2">
                      <CheckIcon size={14} />
                      <RadixSelect.ItemText>
                        {item} (selected)
                      </RadixSelect.ItemText>
                    </div>
                  </ComboboxItem>
                </RadixSelect.Item>
              ) : (
                <RadixSelect.Item
                  key={item}
                  value={item}
                  asChild
                  className="px-4 py-2 border-t border-[#d2cdcd] cursor-pointer hover:bg-[#f5f5f5]"
                >
                  <ComboboxItem>
                    <RadixSelect.ItemText>
                      {item}
                    </RadixSelect.ItemText>
                  </ComboboxItem>
                </RadixSelect.Item>
              )))}
            </ComboboxList>
          </RadixSelect.Content>
        </ComboboxProvider>
      </RadixSelect.Root>
    </div>
  );
}
