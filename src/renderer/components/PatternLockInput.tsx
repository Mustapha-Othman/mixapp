import { useEffect, useMemo, useRef, useState } from "react";
import { useLang } from "../hooks/useLang";

type PatternLockInputProps = {
	value: string;
	onChange: (value: string) => void;
	disabled?: boolean;
};

type NodePosition = {
	id: number;
	row: number;
	col: number;
	x: number;
	y: number;
};

type RelativePoint = {
	x: number;
	y: number;
};

const GRID_NODES: NodePosition[] = Array.from({ length: 9 }, (_item, index) => {
	const row = Math.floor(index / 3);
	const col = index % 3;
	return {
		id: index + 1,
		row,
		col,
		x: ((col + 0.5) / 3) * 100,
		y: ((row + 0.5) / 3) * 100,
	};
});

const NODE_SELECTION_RADIUS = 14;

const parsePattern = (value: string) => {
	const unique = new Set<number>();
	const parsed: number[] = [];
	for (const part of `${value ?? ""}`.split("-")) {
		const asNumber = Number.parseInt(part.trim(), 10);
		if (!Number.isInteger(asNumber) || asNumber < 1 || asNumber > 9) {
			continue;
		}
		if (unique.has(asNumber)) {
			continue;
		}
		unique.add(asNumber);
		parsed.push(asNumber);
	}
	return parsed;
};

const serializePattern = (nodes: number[]) => nodes.join("-");

const findNodeById = (id: number) =>
	GRID_NODES.find((node) => node.id === id) || null;

const findIntermediateNode = (fromId: number, toId: number) => {
	const fromNode = findNodeById(fromId);
	const toNode = findNodeById(toId);
	if (!fromNode || !toNode) {
		return null;
	}
	const rowDelta = Math.abs(fromNode.row - toNode.row);
	const colDelta = Math.abs(fromNode.col - toNode.col);
	if (rowDelta <= 1 && colDelta <= 1) {
		return null;
	}
	if (
		(fromNode.row + toNode.row) % 2 !== 0 ||
		(fromNode.col + toNode.col) % 2 !== 0
	) {
		return null;
	}
	const middleRow = (fromNode.row + toNode.row) / 2;
	const middleCol = (fromNode.col + toNode.col) / 2;
	const middleNode = GRID_NODES.find(
		(node) => node.row === middleRow && node.col === middleCol,
	);
	return middleNode || null;
};

const appendNode = (currentPath: number[], nextId: number) => {
	if (currentPath.includes(nextId)) {
		return currentPath;
	}
	if (currentPath.length === 0) {
		return [nextId];
	}
	const previousNodeId = currentPath[currentPath.length - 1];
	const middleNode = findIntermediateNode(previousNodeId, nextId);
	if (middleNode && !currentPath.includes(middleNode.id)) {
		return [...currentPath, middleNode.id, nextId];
	}
	return [...currentPath, nextId];
};

export default function PatternLockInput({
	value,
	onChange,
	disabled = false,
}: PatternLockInputProps) {
	const { t } = useLang();
	const containerRef = useRef<HTMLDivElement | null>(null);
	const [isDrawing, setIsDrawing] = useState(false);
	const [activePattern, setActivePattern] = useState<number[]>(() =>
		parsePattern(value),
	);
	const [pointerPosition, setPointerPosition] = useState<RelativePoint | null>(
		null,
	);
	const activePointerIdRef = useRef<number | null>(null);

	const activePatternRef = useRef(activePattern);
	useEffect(() => {
		activePatternRef.current = activePattern;
	}, [activePattern]);

	useEffect(() => {
		if (!isDrawing) {
			setActivePattern(parsePattern(value));
		}
	}, [value, isDrawing]);

	const updatePattern = (nextPattern: number[]) => {
		activePatternRef.current = nextPattern;
		setActivePattern(nextPattern);
		onChange(serializePattern(nextPattern));
	};

	const toRelativePointer = (event: React.PointerEvent<HTMLElement>) => {
		const box = containerRef.current?.getBoundingClientRect();
		if (!box || box.width <= 0 || box.height <= 0) {
			return null;
		}
		return {
			x: ((event.clientX - box.left) / box.width) * 100,
			y: ((event.clientY - box.top) / box.height) * 100,
		};
	};

	const findNearestNode = (position: RelativePoint) => {
		let nearestNode: NodePosition | null = null;
		let smallestDistance = Number.POSITIVE_INFINITY;

		for (const node of GRID_NODES) {
			const dx = node.x - position.x;
			const dy = node.y - position.y;
			const distance = Math.sqrt(dx * dx + dy * dy);
			if (distance <= NODE_SELECTION_RADIUS && distance < smallestDistance) {
				smallestDistance = distance;
				nearestNode = node;
			}
		}

		return nearestNode;
	};

	const handlePatternStart = (
		nodeId: number,
		event: React.PointerEvent<HTMLButtonElement>,
	) => {
		if (disabled) {
			return;
		}
		const container = containerRef.current;
		container?.setPointerCapture(event.pointerId);
		activePointerIdRef.current = event.pointerId;
		const startPattern = appendNode([], nodeId);
		updatePattern(startPattern);
		setIsDrawing(true);
		setPointerPosition(toRelativePointer(event));
	};

	const handleNodeEnter = (nodeId: number) => {
		if (!isDrawing || disabled) {
			return;
		}
		updatePattern(appendNode(activePatternRef.current, nodeId));
	};

	const finishPattern = () => {
		const container = containerRef.current;
		const pointerId = activePointerIdRef.current;
		if (
			container &&
			pointerId !== null &&
			container.hasPointerCapture(pointerId)
		) {
			container.releasePointerCapture(pointerId);
		}
		activePointerIdRef.current = null;
		setIsDrawing(false);
		setPointerPosition(null);
	};

	const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
		if (!isDrawing || disabled) {
			return;
		}
		if (
			activePointerIdRef.current !== null &&
			event.pointerId !== activePointerIdRef.current
		) {
			return;
		}
		const nextPosition = toRelativePointer(event);
		setPointerPosition(nextPosition);
		if (!nextPosition) {
			return;
		}
		const nearestNode = findNearestNode(nextPosition);
		if (nearestNode) {
			updatePattern(appendNode(activePatternRef.current, nearestNode.id));
		}
	};

	const clearPattern = () => {
		if (disabled) {
			return;
		}
		updatePattern([]);
		setIsDrawing(false);
		setPointerPosition(null);
	};

	const linePoints = useMemo(() => {
		const points = activePattern
			.map((id) => findNodeById(id))
			.filter((node): node is NodePosition => Boolean(node))
			.map((node) => `${node.x},${node.y}`);

		if (isDrawing && pointerPosition) {
			points.push(`${pointerPosition.x},${pointerPosition.y}`);
		}

		return points.join(" ");
	}, [activePattern, isDrawing, pointerPosition]);

	return (
		<div className="space-y-2">
			<div
				ref={containerRef}
				onPointerMove={handlePointerMove}
				onPointerUp={finishPattern}
				onPointerCancel={finishPattern}
				className="relative mx-auto aspect-square w-full max-w-[220px] touch-none rounded-xl border border-[#2a2a35] bg-[#0f0f10] p-3"
			>
				<svg
					viewBox="0 0 100 100"
					className="pointer-events-none absolute inset-0 h-full w-full"
				>
					{linePoints ? (
						<polyline
							points={linePoints}
							fill="none"
							stroke="#6366f1"
							strokeWidth="2"
							strokeLinecap="round"
							strokeLinejoin="round"
						/>
					) : null}
				</svg>
				{GRID_NODES.map((node) => {
					const isSelected = activePattern.includes(node.id);
					return (
						<button
							key={node.id}
							type="button"
							disabled={disabled}
							onPointerDown={(event) => handlePatternStart(node.id, event)}
							onPointerEnter={() => handleNodeEnter(node.id)}
							className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border text-xl! transition ${
								isSelected
									? "border-[#6366f1] bg-[#6366f1] text-white"
									: "border-[#4b5563] dark:bg-gray-500 bg-gray-300 text-black dark:text-white"
							} ${disabled ? "opacity-60" : ""}`}
							style={{
								left: `${node.x}%`,
								top: `${node.y}%`,
								width: "36px",
								height: "36px",
							}}
						>
							{node.id}
						</button>
					);
				})}
			</div>
			<div className="flex items-center justify-between text-md! text-[#9ca3af]">
				<span className="text-black dark:text-white">
					{value
						? `${t("patternLock.pattern")} ${value}`
						: t("patternLock.drawUnlockPattern")}
				</span>

				<button
					type="button"
					onClick={clearPattern}
					disabled={disabled}
					className="rounded border border-red-800 bg-red-600 text-white px-2 py-1 text-md! disabled:opacity-60"
				>
					{t("common.clear")}
				</button>
			</div>
			<p className="text-md! text-black dark:text-white">
				{t("repairModal.patternSavedHint")}
			</p>
		</div>
	);
}
